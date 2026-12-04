import { defineStore } from 'pinia';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: number;
  type: ToastType;
  title: string;
  message?: string;
}

let nextId = 1;

export const useToastStore = defineStore('toast', {
  state: () => ({
    items: [] as ToastItem[],
  }),
  actions: {
    push(type: ToastType, title: string, message?: string, durationMs = 4000) {
      const id = nextId++;
      this.items.push({ id, type, title, message });
      if (durationMs > 0) {
        setTimeout(() => this.remove(id), durationMs);
      }
    },
    success(title: string, message?: string) {
      this.push('success', title, message);
    },
    error(title: string, message?: string) {
      this.push('error', title, message, 5500);
    },
    warning(title: string, message?: string) {
      this.push('warning', title, message);
    },
    info(title: string, message?: string) {
      this.push('info', title, message);
    },
    remove(id: number) {
      this.items = this.items.filter((t) => t.id !== id);
    },
  },
});
