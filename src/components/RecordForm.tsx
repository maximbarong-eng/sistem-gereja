'use client';

import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';

export type FormField = {
  name: string;
  label: string;
  type?: 'text' | 'date' | 'time' | 'number' | 'select' | 'textarea';
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
};

type RecordFormProps = {
  title: string;
  fields: FormField[];
  submitLabel?: string;
  initialValues?: Record<string, string>;
  onCancel?: () => void;
  onSubmit: (values: Record<string, string>) => Promise<boolean> | boolean;
};

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

export function RecordForm({
  title,
  fields,
  submitLabel = 'Simpan',
  initialValues,
  onCancel,
  onSubmit,
}: RecordFormProps) {
  const [values, setValues] = useState<Record<string, string>>(() => ({
    ...Object.fromEntries(fields.map((field) => [field.name, ''])),
    ...initialValues,
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update(name: string, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const saved = await onSubmit(values);
      if (saved) {
        setValues({
          ...Object.fromEntries(fields.map((field) => [field.name, ''])),
          ...initialValues,
        });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan data.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((field) => (
          <label key={field.name} className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600">{field.label}</span>
            {field.type === 'select' ? (
              <select
                className={inputClass}
                value={values[field.name] ?? ''}
                required={field.required}
                onChange={(event) => update(field.name, event.target.value)}
              >
                <option value="">-- Pilih --</option>
                {field.options?.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : field.type === 'textarea' ? (
              <textarea
                className={inputClass}
                value={values[field.name] ?? ''}
                required={field.required}
                placeholder={field.placeholder}
                rows={2}
                onChange={(event) => update(field.name, event.target.value)}
              />
            ) : (
              <input
                className={inputClass}
                type={field.type ?? 'text'}
                value={values[field.name] ?? ''}
                required={field.required}
                placeholder={field.placeholder}
                onChange={(event) => update(field.name, event.target.value)}
              />
            )}
          </label>
        ))}
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          {saving ? 'Menyimpan...' : submitLabel}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Batal
          </button>
        )}
      </div>
    </form>
  );
}
