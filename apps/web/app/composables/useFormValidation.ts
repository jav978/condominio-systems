import { reactive } from 'vue';

export type FieldValidator<T> = (value: any, form: T) => string | null;

export function useFormValidation<T extends Record<string, any>>(
  form: T,
  rules: Partial<Record<keyof T, FieldValidator<T>>>,
) {
  const errors = reactive<Record<string, string>>({});
  const touched = reactive<Record<string, boolean>>({});

  function validateField(key: keyof T): boolean {
    const k = String(key);
    const rule = rules[key];
    if (!rule) {
      delete errors[k];
      return true;
    }
    const msg = rule(form[key], form);
    if (msg) {
      errors[k] = msg;
      return false;
    }
    delete errors[k];
    return true;
  }

  function touch(key: keyof T) {
    touched[String(key)] = true;
    validateField(key);
  }

  function onInput(key: keyof T) {
    if (touched[String(key)] || errors[String(key)]) {
      validateField(key);
    }
  }

  function validateAll(): boolean {
    let valid = true;
    for (const key of Object.keys(rules) as Array<keyof T>) {
      touched[String(key)] = true;
      if (!validateField(key)) {
        valid = false;
      }
    }
    return valid;
  }

  function reset() {
    for (const k of Object.keys(errors)) delete errors[k];
    for (const k of Object.keys(touched)) delete touched[k];
  }

  function borderClass(key: keyof T): string {
    return errors[String(key)]
      ? 'border-danger focus:outline-none focus:ring-1 focus:ring-danger'
      : 'border-outline-variant';
  }

  return {
    errors,
    touched,
    validateField,
    touch,
    onInput,
    validateAll,
    reset,
    borderClass,
  };
}

export const validators = {
  required:
    (label = 'Este campo') =>
    (v: unknown): string | null => {
      if (v === null || v === undefined || String(v).trim() === '') {
        return `${label} es obligatorio.`;
      }
      return null;
    },
  email:
    (required = true) =>
    (v: unknown): string | null => {
      const s = String(v ?? '').trim();
      if (!s) return required ? 'El correo es obligatorio.' : null;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) {
        return 'Ingresa un correo electrónico válido.';
      }
      return null;
    },
  numberRange:
    (min: number, max: number, label = 'El valor', required = true) =>
    (v: unknown): string | null => {
      if (v === '' || v === null || v === undefined) {
        return required ? `${label} es obligatorio.` : null;
      }
      const n = Number(v);
      if (Number.isNaN(n)) return `${label} debe ser un número válido.`;
      if (n < min || n > max) return `${label} debe estar entre ${min} y ${max}.`;
      return null;
    },
  minNumber:
    (min: number, label = 'El monto', required = true) =>
    (v: unknown): string | null => {
      if (v === '' || v === null || v === undefined) {
        return required ? `${label} es obligatorio.` : null;
      }
      const n = Number(v);
      if (Number.isNaN(n)) return `${label} debe ser un número válido.`;
      if (n < min) return `${label} debe ser al menos ${min}.`;
      return null;
    },
};
