import { useEffect, useRef } from "react";

/** Mantém o item selecionado centralizado em uma faixa com rolagem horizontal.
 *  Rola só a faixa (scrollIntoView moveria também a página). Recentraliza
 *  sempre que `key` muda. */
export function useCenteredItem<Item extends HTMLElement>(key: string) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const itemRef = useRef<Item>(null);

  useEffect(() => {
    const scroller = scrollerRef.current;
    const item = itemRef.current;
    if (!scroller || !item) return;
    const offset = item.getBoundingClientRect().left - scroller.getBoundingClientRect().left;
    scroller.scrollLeft += offset - (scroller.clientWidth - item.clientWidth) / 2;
  }, [key]);

  return { scrollerRef, itemRef };
}
