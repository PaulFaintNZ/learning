// POST /api/module-delete → deletes unpublished modules and their external lesson media. Authors and admins.
// Body: { moduleIds: string[] }; reply: { deletedIds: string[] }.

import { asUuid, AUTHORS, readBody, requireUser, serviceClient } from './_auth'
import { deleteLessonContent, moduleLessons } from './_lesson-content'
import { asError, json, type NetlifyHandler } from './_types'

type Draft = { id: string; title: string; status: string; version: number; published_at: string | null }

const isDraft = (module: Draft) => module.status === 'draft' && module.version === 0 && !module.published_at

export const handler: NetlifyHandler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only.' })
  const who = await requireUser(event, AUTHORS)
  if ('statusCode' in who) return who

  const input = readBody(event).moduleIds
  if (!Array.isArray(input) || !input.length || !input.every((id) => typeof id === 'string' && asUuid(id))) {
    return json(400, { error: 'Choose at least one module to delete.' })
  }
  const ids = [...new Set(input as string[])]
  const supabase = serviceClient()
  const deletedIds: string[] = []
  try {
    const modules: Draft[] = []
    for (let from = 0; from < ids.length; from += 100) {
      const batch = ids.slice(from, from + 100)
      const { data, error } = await supabase.from('modules').select('id, title, status, version, published_at').in('id', batch)
      if (error) throw new Error(error.message)
      const drafts = (data ?? []).filter(isDraft)
      if (drafts.length) {
        const history = await supabase.from('module_versions').select('module_id').in('module_id', drafts.map((module) => module.id))
        if (history.error) throw new Error(history.error.message)
        const published = new Set((history.data ?? []).map((version) => version.module_id))
        if (drafts.some((module) => published.has(module.id))) {
          return json(409, { error: 'Only drafts can be deleted. Published and retired modules are kept.', deletedIds })
        }
      }
      if (data?.some((module) => !isDraft(module))) {
        return json(409, { error: 'Only drafts can be deleted. Published and retired modules are kept.', deletedIds })
      }
      modules.push(...drafts)
    }

    for (const module of modules) {
      const lessons = await moduleLessons(module.id)
      for (const lesson of lessons) await deleteLessonContent(lesson)
      const { data, error } = await supabase.from('modules').delete().eq('id', module.id)
        .eq('status', 'draft').eq('version', 0).is('published_at', null).select('id').maybeSingle()
      if (error) throw new Error(error.message)
      if (!data) {
        const current = await supabase.from('modules').select('id').eq('id', module.id).maybeSingle()
        if (current.error) throw new Error(current.error.message)
        if (current.data) return json(409, { error: 'A selected module is no longer a draft. It was kept.', deletedIds })
        continue
      }
      deletedIds.push(module.id)
      await supabase.from('audit_log').insert({ actor_id: who.id, action: 'delete', entity: 'module', entity_id: module.id, detail: { title: module.title } })
    }
    return json(200, { deletedIds })
  } catch (e) {
    return json(502, { error: 'The modules could not be deleted. Try again.', detail: asError(e).message, deletedIds })
  }
}
