import {
  createLibrary,
  type ComponentRenderProps,
} from '@openuidev/react-lang';
import { openuiLibrary } from '@openuidev/react-ui';
import { createElement } from 'react';
import {
  ScopedFormControl,
  ScopedInput,
  ScopedSelect,
  ScopedTextArea,
} from './scoped-fields';
import {
  OPENUI_COMPONENT_NAMES,
  OPENUI_LIBRARY_VERSION,
} from './contract';

const TEXT_FONTS: Record<string, string> = {
  small: 'var(--openui-text-body-sm)',
  default: 'var(--openui-text-body-default)',
  large: 'var(--openui-text-body-lg)',
  'small-heavy': 'var(--openui-text-body-sm-heavy)',
  'large-heavy': 'var(--openui-text-body-lg-heavy)',
};

function PlainTextContent({ props }: ComponentRenderProps) {
  const size = typeof props.size === 'string' ? props.size : 'default';
  const text = props.text == null ? '' : String(props.text);
  return createElement(
    'div',
    {
      style: {
        font: TEXT_FONTS[size] ?? TEXT_FONTS.default,
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
      },
    },
    text
  );
}

/**
 * Keep original positional schemas. TextContent is plain text, and field
 * adapters scope DOM ids while retaining official controls and state hooks.
 * The validator separately rejects calls and nodes outside this exact list;
 * upstream parent schemas still describe a wider set of child types.
 */
export function createMacroOpenUILibrary() {
  const components = OPENUI_COMPONENT_NAMES.map((name) => {
    const definition = openuiLibrary.components[name];
    if (!definition) throw new Error('The pinned OpenUI catalog is unavailable.');
    if (name === 'Input') return { ...definition, component: ScopedInput };
    if (name === 'TextArea') return { ...definition, component: ScopedTextArea };
    if (name === 'Select') return { ...definition, component: ScopedSelect };
    if (name === 'FormControl') return { ...definition, component: ScopedFormControl };
    if (name !== 'TextContent') return definition;
    return {
      ...definition,
      description: 'Plain text. Markdown and HTML are displayed literally.',
      component: PlainTextContent,
    };
  });
  return createLibrary({
    id: OPENUI_LIBRARY_VERSION,
    root: 'Stack',
    components,
  });
}
