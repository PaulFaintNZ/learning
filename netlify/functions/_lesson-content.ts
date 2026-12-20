import { serviceClient } from './_auth'
import { deleteAsset, deleteUploadAsset, muxConfigured } from './_mux'

type LessonMedia = { id: string; mux_asset_id: string | null; mux_upload_id: string | null }

/** Removes external lesson media before its database rows cascade away. Retries are safe. */
export async function deleteLessonContent(lesson: LessonMedia): Promise<void> {
  const supabase = serviceClient()
  if ((lesson.mux_asset_id || lesson.mux_upload_id) && !muxConfigured()) {
    throw new Error('The video could not be removed because Mux is not configured. Ask an administrator to check the Mux settings and try again.')
  }
  if (lesson.mux_asset_id) await deleteAsset(lesson.mux_asset_id)
  else if (lesson.mux_upload_id) await deleteUploadAsset(lesson.mux_upload_id)

  const paths: string[] = []
  const pageSize = 500
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase.from('lesson_pictures').select('id, storage_path').eq('lesson_id', lesson.id).order('id').range(from, from + pageSize - 1)
    if (error) throw new Error(`The lesson pictures could not be loaded: ${error.message}`)
    paths.push(...(data ?? []).map((picture) => picture.storage_path))
    if (!data || data.length < pageSize) break
  }
  for (let from = 0; from < paths.length; from += 100) {
    const { error } = await supabase.storage.from('content').remove(paths.slice(from, from + 100))
    if (error) throw new Error(`The lesson pictures could not be deleted: ${error.message}`)
  }
}

/** The list of lessons can span more than the API's default page size. */
export async function moduleLessons(moduleId: string): Promise<LessonMedia[]> {
  const supabase = serviceClient()
  const lessons: LessonMedia[] = []
  const pageSize = 500
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase.from('lessons').select('id, mux_asset_id, mux_upload_id').eq('module_id', moduleId).order('id').range(from, from + pageSize - 1)
    if (error) throw new Error(`The lessons could not be loaded: ${error.message}`)
    lessons.push(...(data ?? []))
    if (!data || data.length < pageSize) return lessons
  }
}
