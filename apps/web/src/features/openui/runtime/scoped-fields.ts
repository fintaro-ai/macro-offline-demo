import {
  parseStructuredRules,
  useFormValidation,
  useIsStreaming,
  useStateField,
  type ComponentRenderProps,
} from '@openuidev/react-lang';
import {
  FormControl,
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  TextArea,
} from '@openuidev/react-ui';
import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useId,
  useMemo,
  type ChangeEvent,
  type FocusEvent,
} from 'react';
import { isRecord } from './state';

type FieldProps = {
  name: string;
  placeholder?: string;
  rules?: unknown;
  value?: unknown;
};

type InputProps = FieldProps & {
  type?: 'text' | 'email' | 'password' | 'number' | 'url';
};

type TextAreaProps = FieldProps & { rows?: number };

type SelectProps = FieldProps & {
  items?: unknown;
  size?: 'small' | 'medium' | 'large';
};

type FormControlProps = {
  label: string;
  input: unknown;
  hint?: string;
};

const FIELD_ID_CONTEXT = createContext<string | undefined>(undefined);
const SELECT_SIZES = {
  small: 'sm',
  medium: 'md',
  large: 'lg',
} as const;

function useScopedFieldId() {
  const inherited = useContext(FIELD_ID_CONTEXT);
  const id = useId();
  return inherited ?? 'openui-field-' + id;
}

/**
 * Preserve the SDK's binding/form-state and validation hooks. Only DOM ids are
 * scoped; state names remain stable across saves and reloads.
 */
function useLocalField(props: FieldProps) {
  const id = useScopedFieldId();
  const field = useStateField(props.name, props.value);
  const validation = useFormValidation();
  const streaming = useIsStreaming();
  const rules = useMemo(
    () => parseStructuredRules(props.rules),
    [props.rules]
  );

  useEffect(() => {
    if (streaming || rules.length === 0 || !validation) return;
    validation.registerField(field.name, rules, () => field.value);
    return () => validation.unregisterField(field.name);
  }, [field.name, field.value, rules, streaming, validation]);

  const value =
    typeof field.value === 'string' || typeof field.value === 'number'
      ? String(field.value)
      : '';

  function clearError() {
    validation?.clearFieldError(field.name);
  }

  function setValue(next: string) {
    field.setValue(next);
    if (rules.length > 0) clearError();
  }

  function validateValue(next: string) {
    if (rules.length > 0) {
      validation?.validateField(field.name, next, rules);
    }
  }

  return { id, field, value, streaming, setValue, clearError, validateValue };
}

export function ScopedInput({ props }: ComponentRenderProps<InputProps>) {
  const field = useLocalField(props);
  return createElement(Input, {
    id: field.id,
    name: field.field.name,
    placeholder: props.placeholder ?? '',
    type: props.type ?? 'text',
    value: field.value,
    disabled: field.streaming,
    onFocus: field.clearError,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      field.setValue(event.target.value);
    },
    onBlur: (event: FocusEvent<HTMLInputElement>) => {
      field.validateValue(event.target.value);
    },
  });
}

export function ScopedTextArea({ props }: ComponentRenderProps<TextAreaProps>) {
  const field = useLocalField(props);
  return createElement(TextArea, {
    id: field.id,
    name: field.field.name,
    placeholder: props.placeholder ?? '',
    rows: props.rows ?? 3,
    value: field.value,
    disabled: field.streaming,
    onFocus: field.clearError,
    onChange: (event: ChangeEvent<HTMLTextAreaElement>) => {
      field.setValue(event.target.value);
    },
    onBlur: (event: FocusEvent<HTMLTextAreaElement>) => {
      field.validateValue(event.target.value);
    },
  });
}

function selectItems(value: unknown): { value: string; label: string }[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((item) => {
    if (
      !isRecord(item) ||
      !isRecord(item.props) ||
      typeof item.props.value !== 'string' ||
      item.props.value.length === 0 ||
      seen.has(item.props.value)
    ) {
      return [];
    }
    seen.add(item.props.value);
    return [{
      value: item.props.value,
      label: typeof item.props.label === 'string' ? item.props.label : item.props.value,
    }];
  });
}

export function ScopedSelect({ props }: ComponentRenderProps<SelectProps>) {
  const field = useLocalField(props);
  const items = selectItems(props.items);
  return createElement(
    Select,
    {
      name: field.field.name,
      value: field.value,
      disabled: field.streaming,
      size: SELECT_SIZES[props.size ?? 'medium'],
      onValueChange: (value: string) => {
        field.setValue(value);
        field.validateValue(value);
      },
    },
    createElement(
      SelectTrigger,
      { id: field.id },
      createElement(SelectValue, { placeholder: props.placeholder ?? '' })
    ),
    createElement(
      SelectContent,
      null,
      ...items.map((item) =>
        createElement(SelectItem, { key: item.value, value: item.value }, item.label)
      )
    )
  );
}

export function ScopedFormControl({
  props,
  renderNode,
}: ComponentRenderProps<FormControlProps>) {
  const id = 'openui-field-' + useId();
  const validation = useFormValidation();
  const inputProps =
    isRecord(props.input) && isRecord(props.input.props)
      ? props.input.props
      : undefined;
  const name = inputProps?.name;
  const error = typeof name === 'string' ? validation?.errors[name] : undefined;
  const rules = inputProps?.rules;
  const required = isRecord(rules) && rules.required === true;
  const hint = error ?? props.hint;
  return createElement(
    FormControl,
    null,
    createElement(Label, { htmlFor: id, required, children: props.label }),
    createElement(FIELD_ID_CONTEXT.Provider, { value: id }, renderNode(props.input)),
    hint ? createElement(Hint, { hasError: Boolean(error), children: hint }) : null
  );
}
