// POST /api/quiz-start  →  the questions for a module's quiz, without the answers. Any signed-in member of staff.
//
// Body: { moduleId }
// Reply: { noQuiz: true } when the module has no questions, otherwise
//        { token, passMark, questions: [{ id, prompt, kind, multiple, options: [{ id, label }] }] }
//
// Learners can't read the question tables, so this is the only way they see a question.
// It is asked on the caller's behalf: the module must be published and every lesson done.

import { asUuid, readBody, requireUser, serviceClient } from './_auth'
import { attemptsUsed, isAnswerable, lessonsAllDone, numberSetting, shuffle, signQuizToken } from './_quiz'
import { json, type NetlifyHandler } from './_types'

export const handler: NetlifyHandler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only.' })
  const who = await requireUser(event)
  if ('statusCode' in who) return who

  const moduleId = asUuid(readBody(event).moduleId)
  if (!moduleId) return json(400, { error: 'Which module?' })

  const supabase = serviceClient()
  const { data: module } = await supabase
    .from('modules')
    .select('id, status, version, pass_mark, quiz_question_count')
    .eq('id', moduleId)
    .maybeSingle()
  if (!module || module.status !== 'published') return json(403, { error: 'That module is not published.' })

  if (!(await lessonsAllDone(supabase, who.id, moduleId))) return json(409, { error: 'Finish all the lessons first.' })

  const limit = await numberSetting(supabase, 'max_quiz_attempts', 0)
  if (limit > 0 && (await attemptsUsed(supabase, who.id, moduleId)) >= limit) {
    return json(403, { error: 'You have used all your attempts. Ask your manager.' })
  }

  const { data: questions } = await supabase.from('questions').select('id, prompt, kind').eq('module_id', moduleId).eq('active', true)
  const ids = (questions ?? []).map((q) => q.id)
  const { data: options } = ids.length
    ? await supabase.from('question_options').select('id, question_id, label, is_correct').in('question_id', ids)
    : { data: [] }

  // A question that cannot be answered is left out, or nobody could pass it.
  const usable = (questions ?? []).flatMap((q) => {
    const mine = (options ?? []).filter((o) => o.question_id === q.id)
    const correct = mine.filter((o) => o.is_correct).length
    return isAnswerable(q.kind, mine.length, correct) ? [{ ...q, options: mine, multiple: q.kind !== 'order' && correct > 1 }] : []
  })
  if (!usable.length) return json(200, { noQuiz: true })

  const count = module.quiz_question_count && module.quiz_question_count > 0 ? module.quiz_question_count : usable.length
  const chosen = shuffle(usable).slice(0, count)

  // The options are shuffled and carry no position, so an order question never gives its answer away.
  return json(200, {
    token: signQuizToken({ u: who.id, m: moduleId, v: module.version, q: chosen.map((q) => q.id) }),
    passMark: module.pass_mark,
    questions: chosen.map((q) => ({
      id: q.id,
      prompt: q.prompt,
      kind: q.kind === 'order' ? 'order' : 'choice',
      multiple: q.multiple,
      options: shuffle(q.options).map((o) => ({ id: o.id, label: o.label })),
    })),
  })
}
