/**
 * Declarative WebMCP: three of the app's own forms become tools while they
 * are on screen. The browser reads `toolname`, `tooldescription` and each
 * field's `name` and `toolparamdescription`, fills the fields when an agent
 * calls the tool, and leaves submitting to the person (no `toolautosubmit`).
 *
 * This is Chrome's implementation of a proposal that is not in the WebMCP
 * draft yet (https://developer.chrome.com/docs/ai/webmcp/declarative-api).
 * The attributes are added only where the browser has WebMCP; the forms'
 * own code is untouched and reads the filled values from the `input` events
 * the browser dispatches.
 */

type FieldRecipe = {
  /** The field inside the form. */
  selector: string;
  /** The property's name in the tool's input schema. */
  name: string;
  description: string;
};

type FormRecipe = {
  /** The form in the app, by attributes its component always sets. */
  selector: string;
  toolName: string;
  description: string;
  fields: readonly FieldRecipe[];
};

export const DECLARATIVE_FORMS: readonly FormRecipe[] = [
  {
    selector: 'form[aria-label="New company"]',
    toolName: 'fill_new_company_form',
    description:
      'Fills the open "New company" form of the CRM with a company name. The user reviews it and creates the company themselves.',
    fields: [
      {
        selector: 'input[aria-label="Company name"]',
        name: 'company_name',
        description: 'The company name, e.g. "Donautal Logistik AG".',
      },
    ],
  },
  {
    selector: 'form[aria-label="New project"]',
    toolName: 'fill_new_project_form',
    description:
      'Fills the open "New project" form with a project name. The user reviews it and creates the project themselves.',
    fields: [
      {
        selector: 'input[aria-label="Project name"]',
        name: 'project_name',
        description: 'The project name, e.g. "Release 4.4".',
      },
    ],
  },
  {
    selector: 'form:has(input#email[type="email"])',
    toolName: 'fill_sign_in_email_form',
    description:
      'Fills the email address on the sign-in page. The user continues themselves; the demo then accepts any six-digit code.',
    fields: [
      {
        selector: 'input#email',
        name: 'email',
        description: 'The email address to sign in with.',
      },
    ],
  },
];

const ANNOTATED = 'data-demo-webmcp-form';
/** A field whose `name` this module added. */
const NAMED = 'data-demo-webmcp-named';
/** How long DOM changes settle before the forms are looked for again. */
const SCAN_DELAY_MS = 300;

/** A submit an agent's call led to (`SubmitEvent` additions in Chrome). */
type AgentSubmitEvent = SubmitEvent & {
  agentInvoked?: boolean;
  respondWith?: (response: Promise<unknown>) => void;
};

/** Annotates a form once every field of its recipe is in it. */
function annotate(form: HTMLFormElement, recipe: FormRecipe): boolean {
  const fields = recipe.fields.map((field) => ({
    field,
    element: form.querySelector(field.selector),
  }));
  if (fields.some(({ element }) => !element)) return false;

  for (const { field, element } of fields) {
    // A field the app already named keeps its name.
    if (!element?.getAttribute('name')) {
      element?.setAttribute('name', field.name);
      element?.setAttribute(NAMED, '');
    }
    element?.setAttribute('toolparamdescription', field.description);
  }
  form.setAttribute('toolname', recipe.toolName);
  form.setAttribute('tooldescription', recipe.description);
  form.setAttribute(ANNOTATED, recipe.toolName);
  return true;
}

/** Leaves a form as the app rendered it. */
function removeAnnotations(form: Element): void {
  for (const field of form.querySelectorAll('[toolparamdescription]')) {
    field.removeAttribute('toolparamdescription');
    if (field.hasAttribute(NAMED)) {
      field.removeAttribute('name');
      field.removeAttribute(NAMED);
    }
  }
  for (const name of ['toolname', 'tooldescription', ANNOTATED]) {
    form.removeAttribute(name);
  }
}

/** Annotates every recipe's form that is on the page and not annotated yet. */
export function annotateForms(root: ParentNode = document): string[] {
  const annotated: string[] = [];
  for (const recipe of DECLARATIVE_FORMS) {
    const selector = `${recipe.selector}:not([${ANNOTATED}])`;
    for (const form of root.querySelectorAll<HTMLFormElement>(selector)) {
      if (annotate(form, recipe)) annotated.push(recipe.toolName);
    }
  }
  return annotated;
}

/**
 * Answers the agent once the person has submitted a form it filled. The
 * app's own submit handler ran first and kept the page (`preventDefault`).
 */
function answerAgentSubmit(event: AgentSubmitEvent): void {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.hasAttribute(ANNOTATED)) {
    return;
  }
  if (!event.agentInvoked || !event.defaultPrevented || !event.respondWith) {
    return;
  }
  event.respondWith(
    Promise.resolve(
      'The user reviewed the form and submitted it in the page. Use get_current_view or a list tool to see the result.'
    )
  );
}

/**
 * Keeps the forms annotated as they come and go (they live in dialogs).
 * Returns the function that stops it and removes the annotations.
 */
export function watchDeclarativeForms(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const scan = () => {
    timer = undefined;
    annotateForms();
  };
  const observer = new MutationObserver(() => {
    timer ??= setTimeout(scan, SCAN_DELAY_MS);
  });

  annotateForms();
  observer.observe(document.body, { childList: true, subtree: true });
  document.addEventListener('submit', answerAgentSubmit);

  return () => {
    observer.disconnect();
    clearTimeout(timer);
    document.removeEventListener('submit', answerAgentSubmit);
    for (const form of document.querySelectorAll(`form[${ANNOTATED}]`)) {
      removeAnnotations(form);
    }
  };
}
