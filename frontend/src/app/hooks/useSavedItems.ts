import { useCallback, useEffect, useState } from "react";
import { useSession } from "../providers/SessionProvider";
import { useToast } from "../components/Toast";
import {
  savedItemsCreate,
  savedItemsDelete,
  savedItemsList,
  SavedItemDto,
  SavedItemType,
} from "../api/endpoints";

/**
 * The signed-in user's saved items, with optimistic toggling. Anonymous users who try to save
 * are sent to sign-in and returned to the current page afterwards.
 */
export function useSavedItems() {
  const { session } = useSession();
  const toast = useToast();
  const [items, setItems] = useState<SavedItemDto[]>([]);

  useEffect(() => {
    if (!session.signedIn) {
      setItems([]);
      return;
    }
    let cancelled = false;
    savedItemsList()
      .then((list) => { if (!cancelled) setItems(list); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [session.signedIn]);

  const find = useCallback(
    (type: SavedItemType, id: number) => items.find((s) => s.itemType === type && s.itemId === id),
    [items],
  );

  const isSaved = useCallback((type: SavedItemType, id: number) => find(type, id) != null, [find]);

  const toggle = useCallback(async (type: SavedItemType, id: number) => {
    if (!session.signedIn) {
      const here = window.location.hash.replace(/^#/, "") || "/";
      window.location.hash = `#/login?next=${encodeURIComponent(here)}`;
      return;
    }
    const existing = find(type, id);
    const previous = items;
    if (existing) {
      setItems(previous.filter((s) => s.id !== existing.id));
    } else {
      setItems([...previous, { id: -id, itemType: type, itemId: id }]); // placeholder until the server answers
    }
    try {
      if (existing) {
        await savedItemsDelete(existing.id);
      } else {
        const created = await savedItemsCreate({ itemType: type, itemId: id });
        setItems((current) => current.map((s) => (s.itemType === type && s.itemId === id ? created : s)));
      }
    } catch {
      setItems(previous);
      toast("Couldn't update your saved items. Please try again.", "err");
    }
  }, [session.signedIn, find, items, toast]);

  return { isSaved, toggle };
}
