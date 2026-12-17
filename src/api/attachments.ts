import {csrfToken} from './auth';
import {url} from './workspace';

export async function uploadAttachments(path: string, files: File[], caption = '') {
  if (files.length > 20) throw new Error('A record can hold at most 20 attachments.');
  let uploaded = 0;
  const destination = url(path);
  for (const file of files) {
    const data = new FormData();
    data.append('file', file);
    data.append('caption', caption);
    const response = await fetch(destination, {
      method: 'POST',
      credentials: 'include',
      headers: {'X-CSRFToken': await csrfToken()},
      body: data,
    });
    let result: {error?: string};
    try {
      result = await response.json() as {error?: string};
    } catch {
      throw new Error(`${uploaded} file(s) saved. ${file.name}: Upload failed.`);
    }
    if (!response.ok) throw new Error(`${uploaded} file(s) saved. ${file.name}: ${result.error || 'Upload failed.'}`);
    uploaded++;
  }
  return uploaded;
}

export const uploadWorkAttachments = (id: number, files: File[], caption = '') =>
  uploadAttachments(`work/${id}/attachments`, files, caption);

export const uploadProjectAttachments = (id: number, files: File[], caption = '') =>
  uploadAttachments(`projects/${id}/attachments`, files, caption);
