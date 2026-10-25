export const MAX_CLOUD_BYTES = 25 * 1024 * 1024;
export function validateCloudPdf(blob: Blob) {
  if (blob.type !== 'application/pdf') throw new Error('Only PDF documents can be saved to the cloud. Convert images to a PDF first.');
  if (!blob.size || blob.size > MAX_CLOUD_BYTES) throw new Error('Choose a PDF smaller than 25 MB.');
}
export function cloudPath(userId: string, documentId: string) { return `${userId}/${documentId}/document.pdf`; }
export function relevantPassages(text: string, question: string) {
  const chunks = text.match(/[\s\S]{1,2500}/g) ?? [];
  const words = [...new Set(question.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [])];
  return chunks.map((text, i) => ({ text, i, score: words.reduce((sum, w) => sum + (text.toLowerCase().includes(w) ? 1 : 0), 0) }))
    .sort((a,b) => b.score-a.score || a.i-b.i).slice(0,6).sort((a,b)=>a.i-b.i)
    .map(c => `[Passage ${c.i+1}]\n${c.text}`).join('\n\n');
}
