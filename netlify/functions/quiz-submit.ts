// POST /api/quiz-submit  →  marks a quiz attempt and records where the person stands. Any signed-in member of staff.
//
// Body: { moduleId, token, answers: { [questionId]: optionId[] } }
//       or { moduleId } alone for a module that has no quiz (finishing it is then the check).
// Reply: { passed, score, passMark, status, results: [{ id, correct, explanation }] }
//
// Rows that prove competency (quiz_attempts, competencies) are written only here, with the
// service key. The pass mark is the module's own; being right means choosing exactly the
// correct options, or for an "order" question picking exactly the right steps in exactly
// the right order. The explanation is returned only for questions that were got wrong.

import { asUuid, readBody, requireUser, serviceClient } from './_auth'
import { brandedHtml, graphConfigured, sendMail } from './_mail'
import {
  attemptsUsed,
  ensureInProgress,
  lessonsAllDone,
  numberSetting,
  readQuizToken,
  recordQuizPassed,
  sameSequence,
  sameSet,
} from './_quiz'
import { json, type NetlifyHandler } from './_types'

export const handler: NetlifyHandler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only.' })
  const who = await requireUser(event)
  if ('statusCode' in who) return who

  const body = readBody(event)
  const moduleId = asUuid(body.moduleId)
  if (!moduleId) return json(400, { error: 'Which module?' })

  const supabase = serviceClient()
  const { data: module } = await supabase
    .from('modules')
    .select('id, title, status, version, pass_mark, requires_signoff, refresh_months')
    .eq('id', moduleId)
    .maybeSingle()
  if (!module || module.status !== 'published') return json(403, { error: 'That module is not published.' })
  if (!(await lessonsAllDone(supabase, who.id, moduleId))) return json(409, { error: 'Finish all the lessons first.' })

  const limit = await numberSetting(supabase, 'max_quiz_attempts', 0)
  if (limit > 0 && (await attemptsUsed(supabase, who.id, moduleId)) >= limit) {
    return json(403, { error: 'You have used all your attempts. Ask your manager.' })
  }

  // Without a token this is only allowed for a module that has nothing to ask.
  if (body.token === undefined) {
    const { data: asked } = await supabase.from('questions').select('id').eq('module_id', moduleId).eq('active', true).limit(1)
    if (asked?.length) return json(400, { error: 'Start the quiz first.' })
    const status = await recordQuizPassed(supabase, who.id, module)
    return json(200, { passed: true, score: 100, passMark: module.pass_mark, status, results: [] })
  }

  const token = readQuizToken(body.token)
  if (!token || token.u !== who.id || token.m !== moduleId) return json(400, { error: 'This quiz has expired. Start it again.' })
  if (token.v !== module.version) return json(409, { error: 'This module was updated while you were answering. Start the quiz again.' })

  const { data: questions } = await supabase.from('questions').select('id, explanation, kind').in('id', token.q)
  const { data: options } = token.q.length
    ? await supabase.from('question_options').select('id, question_id, is_correct, position').in('question_id', token.q)
    : { data: [] }
  const asked = questions ?? []
  if (!asked.length) return json(400, { error: 'This quiz has expired. Start it again.' })

  const given = body.answers && typeof body.answers === 'object' ? (body.answers as Record<string, unknown>) : {}
  const results = asked.map((q) => {
    const mine = (options ?? []).filter((o) => o.question_id === q.id)
    const picked = Array.isArray(given[q.id]) ? (given[q.id] as unknown[]).filter((v): v is string => typeof v === 'string' && mine.some((o) => o.id === v)) : []
    const right = mine.filter((o) => o.is_correct)
    const correct =
      q.kind === 'order'
        // The steps that belong, in their correct order, and nothing else.
        ? right.length > 1 && sameSequence(picked, right.sort((a, b) => a.position - b.position).map((o) => o.id))
        : right.length > 0 && sameSet([...new Set(picked)], right.map((o) => o.id))
    return { id: q.id, picked, correct, explanation: correct ? '' : q.explanation }
  })
  const right = results.filter((r) => r.correct).length
  const score = Math.round((right / results.length) * 100)
  const passed = score >= module.pass_mark

  const { error: attemptError } = await supabase.from('quiz_attempts').insert({
    profile_id: who.id,
    module_id: moduleId,
    module_version: module.version,
    score,
    passed,
    answers: results.map((r) => ({ question_id: r.id, selected: r.picked, correct: r.correct })),
  })
  if (attemptError) return json(500, { error: 'Your answers could not be saved. Try again.', detail: attemptError.message })

  let status: 'competent' | 'quiz_passed' | 'in_progress' = 'in_progress'
  if (passed) status = await recordQuizPassed(supabase, who.id, module)
  else {
    await ensureInProgress(supabase, who.id, moduleId, module.version)
    await tellManagerAfterRepeatedFails(who.id, who.fullName || who.email, module.id, module.title)
  }

  return json(200, {
    passed,
    score,
    passMark: module.pass_mark,
    status,
    results: results.map((r) => ({ id: r.id, correct: r.correct, explanation: r.explanation })),
  })
}

/** After the set number of fails in a row, emails the person's manager once. Never lets a mail problem fail the attempt. */
async function tellManagerAfterRepeatedFails(profileId: string, name: string, moduleId: string, moduleTitle: string) {
  try {
    const supabase = serviceClient()
    const threshold = await numberSetting(supabase, 'fails_before_manager_told', 2)
    if (threshold < 1 || !graphConfigured()) return

    const { data: attempts } = await supabase
      .from('quiz_attempts')
      .select('passed')
      .eq('profile_id', profileId)
      .eq('module_id', moduleId)
      .order('created_at', { ascending: false })
      .limit(threshold + 1)
    const rows = attempts ?? []
    const failsInARow = rows.findIndex((a) => a.passed)
    if ((failsInARow === -1 ? rows.length : failsInARow) !== threshold) return

    const { data: person } = await supabase.from('profiles').select('manager_id').eq('id', profileId).maybeSingle()
    if (!person?.manager_id) return
    const { data: manager } = await supabase.from('profiles').select('email, full_name, active').eq('id', person.manager_id).maybeSingle()
    if (!manager?.active) return

    const first = manager.full_name.split(/\s+/)[0] || 'there'
    const subject = `${name} needs help with "${moduleTitle}"`
    await sendMail({
      to: [manager.email],
      subject,
      text: `Hi ${first},\n\n${name} has not passed the quiz for "${moduleTitle}" after ${threshold} attempts in a row. It may be worth a quick chat to see what they are finding hard.`,
      html: brandedHtml({
        heading: `Hi ${first}`,
        paragraphs: [
          `${name} has not passed the quiz for "${moduleTitle}" after ${threshold} attempts in a row.`,
          'It may be worth a quick chat to see what they are finding hard.',
        ],
      }),
    })
    await supabase.from('reminder_log').insert({ profile_id: person.manager_id, kind: 'quiz_fails', subject })
  } catch {
    // The person's result is already saved; a failed email must not undo or hide it.
  }
}
