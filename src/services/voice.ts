export function speakHebrew(text: string, enabled: boolean): void {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'he-IL';
    utterance.rate = 1.02;
    utterance.pitch = 1;

    const voices = window.speechSynthesis.getVoices();
    const hebrewVoice = voices.find((v) => v.lang.toLowerCase().startsWith('he'));
    if (hebrewVoice) {
      utterance.voice = hebrewVoice;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // ignore speech errors in restricted environments
  }
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}
