export type QuizChoiceValue = string | number | boolean;
export type QuizChoice = QuizChoiceValue | {value:QuizChoiceValue;text?:string};
export interface QuizElement {type:string;name:string;title:string;choices?:QuizChoice[];isRequired?:boolean;rateMin?:number;rateMax?:number;minRateDescription?:string;maxRateDescription?:string}
export function quizChoices(choices:QuizChoice[] = []) {
 const values=choices.map((choice,index)=>({key:`choice_${index}`,value:typeof choice==='object'?choice.value:choice,text:typeof choice==='object'?choice.text??String(choice.value):String(choice)}));
 return values.map(choice=>({...choice,text:values.filter(item=>item.text===choice.text).length>1?`${choice.text} (${typeof choice.value==='string'?'text':typeof choice.value})`:choice.text}));
}
export function quizChoiceKey(choices:QuizChoice[]|undefined,value:unknown):string{return quizChoices(choices).find(choice=>choice.value===value)?.key??'';}
export function quizChoiceValue(choices:QuizChoice[]|undefined,key:string):QuizChoiceValue|undefined{return quizChoices(choices).find(choice=>choice.key===key)?.value;}
export function quizAnswerText(answer:unknown,choices?:QuizChoice[]):string {
 if(answer===undefined||answer===null)return 'Not answered';
 if(Array.isArray(answer))return answer.length?answer.map(item=>quizAnswerText(item,choices)).join(', '):'Not answered';
 const choice=choices?.find(choice=>(typeof choice==='object'?choice.value:choice)===answer);
 if(choice && typeof choice==='object' && choice.text)return choice.text;
 if(typeof answer==='boolean')return answer?'Yes':'No';
 return String(answer);
}
export interface QuizMeta {
  id: string;
  title: string;
  description: string | null;
  ecosystem_id: string | null;
  time_limit: number | null;
  passing_score: number | null;
}

function isQuizAnswerPresent(answer: unknown): boolean {
  if (answer === undefined || answer === null) return false;
  if (typeof answer === 'string') return answer.trim().length > 0;
  if (Array.isArray(answer)) return answer.length > 0;
  return true;
}

export function extractQuizMeta(data: unknown): QuizMeta {
  const raw = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  return {
    id: typeof raw.id === 'string' ? raw.id : '',
    title: typeof raw.title === 'string' ? raw.title : '',
    description: typeof raw.description === 'string' && raw.description.trim() ? raw.description : null,
    ecosystem_id: typeof raw.ecosystem_id === 'string' && raw.ecosystem_id.trim() ? raw.ecosystem_id.trim() : null,
    time_limit: typeof raw.time_limit === 'number' && Number.isFinite(raw.time_limit) ? raw.time_limit : null,
    passing_score: typeof raw.passing_score === 'number' && Number.isFinite(raw.passing_score) ? raw.passing_score : null,
  };
}

export function hasQuizAnswer(answers: Record<string, unknown>): boolean {
  return Object.values(answers).some(isQuizAnswerPresent);
}

export function countAnsweredRequired(elements: QuizElement[], answers: Record<string, unknown>): { answered: number; total: number } {
  const required = elements.filter((element) => element.isRequired !== false);
  const answered = required.filter((element) => isQuizAnswerPresent(answers[element.name])).length;
  return { answered, total: required.length };
}

export function quizElements(data: unknown): QuizElement[] {
  const quiz = data as {
    survey_json?: { elements?: QuizElement[]; pages?: Array<{ elements?: QuizElement[] }> };
    config?: { elements?: QuizElement[]; pages?: Array<{ elements?: QuizElement[] }> };
    questions?: Array<{ id: string; text: string; type: string; options?: Array<{ id: string; text: string }> }>;
  };
  const config = quiz.survey_json || quiz.config;
  if (config) {
    return [...(config.elements || []), ...(config.pages || []).flatMap((page) => page.elements || [])]
      .filter((element) => !['html', 'image'].includes(element.type))
      .map((element) => ({
        type: element.type,
        name: element.name,
        title: element.title,
        choices: element.choices,
        isRequired: element.isRequired !== false,
        rateMin: element.rateMin,
        rateMax: element.rateMax,
        minRateDescription: element.minRateDescription,
        maxRateDescription: element.maxRateDescription,
      }));
  }
  return (quiz.questions || []).map((question) => ({
    name: question.id,
    title: question.text,
    type: question.type === 'multiple_choice' ? 'radiogroup' : question.type === 'true_false' ? 'boolean' : 'text',
    choices: question.options?.map((option) => ({ value: option.id, text: option.text })),
    isRequired: true,
  }));
}

export function quizAnswerErrors(elements: QuizElement[], answers: Record<string, unknown>): string[] {
  if (!elements.length) return ['This quiz has no usable questions. Ask a steward to repair it.'];
  return elements.flatMap((element, index) => {
    if (!['radiogroup', 'checkbox', 'dropdown', 'boolean', 'rating', 'text', 'comment'].includes(element.type)) {
      return [`Question ${index + 1} uses an unavailable format. Ask a steward to repair this quiz.`];
    }
    const answer = answers[element.name];
    return element.isRequired !== false && !isQuizAnswerPresent(answer)
      ? [`Answer question ${index + 1}: ${element.title}`]
      : [];
  });
}
