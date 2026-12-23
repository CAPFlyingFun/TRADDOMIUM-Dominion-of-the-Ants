/** TEXT LEAVING THE GAME: to the clipboard, or as a file to send or to keep. */

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** The phone's own sheet, where it can be sent or put in Files. Where there is none, a download. */
export async function saveFile(name: string, text: string, type = 'text/plain'): Promise<'sent' | 'saved' | 'closed'> {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'sent';
    } catch (error) {
      // Closing the sheet is not a failure.
      if ((error as Error).name === 'AbortError') return 'closed';
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return 'saved';
}
