"use client";

/**
 * The company list's sort, remembered in this browser (owner, 2026-12-08) - `localStorage`, never
 * sent anywhere, shaped like `@minty/shared`'s `contact/tucked.ts`: the setter saves and tells
 * every mounted reader, and another tab follows through the `storage` event. A browser that never
 * picked, a value that is not one of the four, or storage that cannot be read gives Last viewed.
 */

import { useSyncExternalStore } from "react";

import { DEFAULT_SORT, isSortOrder, type SortOrder } from "@/features/entities/lib/entityRows";

export const SORT_KEY = "minty-entity-sort";

const listeners = new Set<() => void>();

/** This page's choice, used once storage has refused to read or to save it. */
let unsaved: SortOrder = DEFAULT_SORT;
let storageFailed = false;

function read(): SortOrder {
  if (storageFailed) return unsaved;
  try {
    const stored = localStorage.getItem(SORT_KEY);
    return isSortOrder(stored) ? stored : DEFAULT_SORT;
  } catch {
    return unsaved;
  }
}

const readOnServer = (): SortOrder => DEFAULT_SORT;

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SORT_KEY || e.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function setSortChoice(next: SortOrder): void {
  unsaved = next;
  try {
    localStorage.setItem(SORT_KEY, next);
  } catch (err) {
    // not remembered past this page, but the list still re-sorts now
    storageFailed = true;
    console.error("[entities] the list's sort was not saved", err);
  }
  for (const listener of listeners) listener();
}

export function useSortChoice(): SortOrder {
  return useSyncExternalStore(subscribe, read, readOnServer);
}
