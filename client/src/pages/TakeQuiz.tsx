import { useEffect, useRef, useState } from "react";
import { useRoute, useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuiz, useSubmitQuizResult } from "@/hooks/use-courses";
import { apiErrorMessage } from "@/lib/api-error-message";
import {
  countAnsweredRequired,
  extractQuizMeta,
  hasQuizAnswer,
  quizAnswerErrors,
  quizElements,
} from '@/lib/quiz-answer';
import { QuizAnswerField } from '@/components/QuizAnswerField';
import { joinReturnPath, joinTargetEcosystemId } from '@/lib/join-gates';

interface QuizSubmitResponse {
  id?: string;
  result?: { id?: string };
  grading?: {
    is_passed?: boolean | null;
    score?: number;
    result_metadata?: {
      correctCount?: number;
      gradableQuestions?: number;
    };
  };
  tiles_created?: number;
}

export default function TakeQuiz() {
  const [, params] = useRoute("/quiz/take/:id");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { user, member, refreshSession } = useAuth();
  const returnTo = joinReturnPath(window.location.search);
  const queryEcosystemId = joinTargetEcosystemId(window.location.search);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [restoredDraft, setRestoredDraft] = useState(false);
  const [startTime] = useState(Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [validation, setValidation] = useState('');

  const quizId = params?.id;
  const { data: quizData, isLoading, error } = useQuiz(quizId || "");
  const submitResultMutation = useSubmitQuizResult(quizId || "");

  const quiz = quizData ? extractQuizMeta(quizData) : null;
  const targetEcosystemId = queryEcosystemId ?? quiz?.ecosystem_id ?? undefined;
  const elements = quizData ? quizElements(quizData) : [];
  const requiredProgress = countAnsweredRequired(elements, answers);
  const draftKey = quizId ? `neos:quiz-draft:${user?.id ?? member?.id ?? 'anon'}:${quizId}` : '';
  const previousQuizIdRef = useRef<string | undefined>(quizId);

  useEffect(() => {
    const quizChanged = previousQuizIdRef.current !== quizId;
    previousQuizIdRef.current = quizId;
    if (!draftKey) {
      if (quizChanged) setAnswers({});
      setRestoredDraft(false);
      return;
    }
    try {
      const raw = window.sessionStorage.getItem(draftKey);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && hasQuizAnswer(parsed as Record<string, unknown>)) {
          setAnswers(parsed as Record<string, unknown>);
          setRestoredDraft(true);
          return;
        }
      }
    } catch {
      // Storage may be unavailable in restricted browser contexts.
    }
    if (quizChanged) setAnswers({});
    setRestoredDraft(false);
  }, [draftKey, quizId]);

  function setAnswer(name: string, value: unknown) {
    setAnswers((prev) => {
      const next = { ...prev, [name]: value };
      if (draftKey) {
        try {
          window.sessionStorage.setItem(draftKey, JSON.stringify(next));
        } catch {
          // Storage may be unavailable or full.
        }
      }
      return next;
    });
  }

  function clearAnswers() {
    setAnswers({});
    setValidation('');
    setRestoredDraft(false);
    if (draftKey) {
      try {
        window.sessionStorage.removeItem(draftKey);
      } catch {
        // Storage may be unavailable.
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if ((!member?.id && !user?.id) || !quizId || !quiz) return;

    const errors = quizAnswerErrors(elements, answers);
    if (errors.length) {
      setValidation(errors.join(' '));
      return;
    }
    setValidation('');
    setSubmitting(true);
    try {
      const timeSpent = Math.floor((Date.now() - startTime) / 1000);
      const payload: Record<string, unknown> = {
        survey_results: answers,
        time_spent: timeSpent || undefined,
      };
      if (queryEcosystemId || (targetEcosystemId && !quiz.ecosystem_id)) {
        payload.target_ecosystem_id = targetEcosystemId;
      }
      const response = await submitResultMutation.mutateAsync(payload);

      if (draftKey) {
        try {
          window.sessionStorage.removeItem(draftKey);
        } catch {
          // Storage may be unavailable.
        }
      }
      setRestoredDraft(false);

      const submitPayload = response as unknown as QuizSubmitResponse;
      const result = submitPayload.result ?? submitPayload;
      const grading = submitPayload.grading;
      const tilesCreated = submitPayload.tiles_created || 0;
      const resultId = result?.id;

      let title = "Quiz Submitted!";
      let description = "Your answers have been saved successfully";
      let variant: "default" | "destructive" | undefined;

      if (grading && grading.is_passed !== null && grading.is_passed !== undefined) {
        const meta = grading.result_metadata || {};
        const scoreText = meta.correctCount !== undefined && meta.gradableQuestions
          ? `${meta.correctCount}/${meta.gradableQuestions} correct (${grading.score}%)`
          : `${grading.score}%`;

        if (grading.is_passed) {
          title = "Passed!";
          description = `You scored ${scoreText}. Great work!`;
        } else {
          title = "Not Passed";
          description = `You scored ${scoreText}. Review your results to see what to improve.`;
          variant = "destructive";
        }
      }

      if (tilesCreated > 0) {
        description += ` \u2022 ${tilesCreated} profile insight${tilesCreated > 1 ? "s" : ""} added!`;
      }

      toast({ title, description, variant });
      await refreshSession();
      const resultsParams = new URLSearchParams({ returnTo });
      if (targetEcosystemId) {
        resultsParams.set('ecosystem', targetEcosystemId);
      }
      setLocation(`${resultId ? `/quiz/results/${resultId}` : `/quiz/results/${quizId}`}?${resultsParams.toString()}`);
    } catch {
      // useSubmitQuizResult already toasted the failure; stay on the quiz so answers are kept.
    } finally {
      setSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto">
        <Card>
          <CardContent className="p-12 text-center">
            <p className="text-muted-foreground">Loading quiz...</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error || !quiz || !quiz.id) {
    return (
      <div className="max-w-4xl mx-auto">
        <Card>
          <CardContent className="p-12 text-center space-y-4">
            <p className="text-destructive">
              {error ? apiErrorMessage(error) : "Quiz not found"}
            </p>
            <Button onClick={() => setLocation(returnTo)} data-testid="button-back">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Return to where you started
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex items-center gap-4">
        <Button
          variant="outline"
          size="icon"
          onClick={() => setLocation(returnTo)}
          aria-label="Return to where you started"
          data-testid="button-back-to-list"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold" data-testid="text-quiz-title">
            {quiz.title}
          </h1>
          {quiz.description && (
            <p className="text-muted-foreground mt-1">{quiz.description}</p>
          )}
        </div>
      </div>

      {restoredDraft && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 border border-border bg-card px-4 py-3 text-sm"
        >
          <span>Draft answers restored from this browser session.</span>
          <Button type="button" variant="outline" size="sm" onClick={clearAnswers}>
            Clear answers
          </Button>
        </div>
      )}

      {validation && <p role="alert" className="text-sm text-destructive">{validation}</p>}
      <form onSubmit={handleSubmit}>
        <div className="space-y-4">
          {elements.map((el, idx) => (
            <Card key={el.name}>
              <CardContent className="p-6">
                <p className="font-medium mb-4">
                  {idx + 1}. {el.title}
                </p>
                <QuizAnswerField element={el} value={answers[el.name]} onChange={(v) => setAnswer(el.name, v)} />
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="mt-6 space-y-3 border-t border-border pt-4">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Answered {requiredProgress.answered} of {requiredProgress.total} required questions
          </p>
          <div className="flex justify-end">
            <Button type="submit" size="lg" disabled={submitting || elements.length === 0}>
              {submitting ? "Submitting..." : "Submit Quiz"}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
