import { useUiStore } from "../store/uiStore";

export type Lang = "id" | "en";

export function useText(): (id: string, en: string) => string {
  const lang = useUiStore((s) => s.lang);
  return (id, en) => (lang === "en" ? en : id);
}
