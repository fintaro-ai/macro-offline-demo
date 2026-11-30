import { describe, expect, it } from 'vitest';
import { OPENUI_MAX_SOURCE_BYTES } from './contract';
import { validateOpenUISource } from './load-runtime';

const MINIMAL_SOURCE = 'root = Stack([TextContent("Hello")])';

describe('macro-openui-v1 parser gate', () => {
  it('accepts a complete source with local state actions', async () => {
    const source = [
      'root = Stack([Input("note", "Note", "text", null, $note), TextContent($note), Button("Reset", @Reset($note))])',
      '$note = ""',
    ].join('\n');
    expect(await validateOpenUISource(source)).toEqual({ valid: true });
  });

  it('accepts signed numeric literals in state defaults and local Set values', async () => {
    const source = [
      'root = Stack([Button("Set", @Set($n, -2))])',
      '$n = -1',
    ].join('\n');
    expect(await validateOpenUISource(source)).toEqual({ valid: true });
  });

  it('rejects prefixed inline fences before upstream preprocessing', async () => {
    const source = [
      'plain',
      '```openui $a = "x"',
      '```',
      '```openui $b = $a + $a',
      '```',
      'root = Stack([TextContent($b)])',
    ].join('\n');
    expect(await validateOpenUISource(source)).toMatchObject({
      valid: false,
      code: 'unsupported',
    });
    expect(await validateOpenUISource(
      'root = Stack([TextContent("```")])'
    )).toMatchObject({ valid: false, code: 'unsupported' });
  });

  it('accepts safe fields in conditional component expressions', async () => {
    const source = [
      'root = Stack([$visible ? Input("note", "Note", "text", {required:true}, $note) : TextContent("Hidden")])',
      '$visible = true',
      '$note = ""',
    ].join('\n');
    expect(await validateOpenUISource(source)).toEqual({ valid: true });
  });

  it('allows direct local actions grouped by Action', async () => {
    const source = [
      'root = Stack([Button("Update", Action([@Set($note, "updated"), @Reset($count)])), TextContent($note)])',
      '$note = ""',
      '$count = 0',
    ].join('\n');
    expect(await validateOpenUISource(source)).toEqual({ valid: true });
  });

  it('accepts the subset schemas through nested cards, tabs, forms, and charts', async () => {
    const source = [
      'root = Stack([Card([CardHeader("Summary"), Table([Col("Label", ["A"]), Col("Value", [1], "number")])]), Tabs([TabItem("bars", "Bars", [BarChart(["A"], [Series("Count", [1])])]), TabItem("pie", "Parts", [PieChart(["A"], [1])])]), Form("local", Buttons([Button("Reset", @Reset($note))]), [FormControl("Note", Input("note", "Note", "text", null, $note))])])',
      '$note = ""',
    ].join('\n');
    expect(await validateOpenUISource(source)).toEqual({ valid: true });
  });

  it('keeps interpreter marker words in text literal', async () => {
    expect(await validateOpenUISource(
      'root = Stack([TextContent("k steps typeName mappedProps valueAST")])'
    )).toEqual({ valid: true });
  });

  it('does not interpret action names inside plain text', async () => {
    expect(
      await validateOpenUISource(
        'root = Stack([TextContent("Query @OpenUrl <img src=x>")])'
      )
    ).toEqual({ valid: true });
  });

  it.each([
    '',
    'root = Stack([TextContent("unfinished")',
    'root = Stack([missing])',
    'root = Stack([TextContent()])',
    'panel = Stack([TextContent("missing explicit root")])',
    'root = Stack([Image("https://example.invalid/pixel")])',
    'root = Stack([MarkDownRenderer("![pixel](https://example.invalid/pixel)")])',
    'root = Stack([Button("Link", @OpenUrl("https://example.invalid"))])',
    'root = Stack([Button("Send", @ToAssistant("message"))])',
    'root = Stack([Button("Run", @Run(task))])',
    'root = Stack([Button("Set", @Set("__proto__", 1))])',
    'root = Stack([Input("note", "Note", "text", null, $show ? {__reactive:"assign",target:"$note",expr:null} : "")])\n$show = true\n$note = ""',
    'root = Stack([Button("Grow", @Set($note, $note + $note))])\n$note = "x"',
    'root = Stack([Input("note", "Note", "text", null, $note = $note + $note)])\n$note = "x"',
    'root = Stack([TextContent($note)])\n$seed = "x"\n$note = $seed + $seed',
    'root = Stack([Button("Reset", @Reset("constructor"))])',
    'root = Stack([Button("Set", @Set($__proto__, 1))])',
    'root = Stack([Button("Reset", @Reset($constructor))])',
    'root = Stack([Button("Set", {steps:[{type:"set",target:"__proto__",valueAST:{k:"Obj",entries:[]}}]})])',
    'root = Stack([Button("Reset", Action([{type:"reset",targets:["__proto__"]}]))])',
    'root = Stack([{k:"Comp",name:"Input",mappedProps:{name:"constructor"}}])',
    'root = Stack([$show ? Input("__proto__", "Unsafe") : TextContent("Hidden")])\n$show = true',
    'root = Stack([$show ? Input("note", "Note", "text", {pattern: "(a+)+"}) : TextContent("Hidden")])\n$show = true',
    'root = Stack([TextContent(@Count([1, 2]))])',
    'root = Stack([Button("Run", {steps: [{type: "open_url", url: "https://example.invalid"}]})])',
    'root = Stack([{type: "element", typeName: "Image", props: {src: "https://example.invalid/pixel"}, partial: false}])',
    'root = Stack([Input("__proto__", "Unsafe")])',
    'root = Stack([Input("note", "Note", "text", {pattern: "(a+)+"})])',
    'root = Stack([TextContent("Hello")])\nremote = Query("read", {})',
    'root = Stack([TextContent("Hello")])\nremote = Mutation("write", {})',
    ']]>openui:response\nroot = Stack([TextContent("Hello")])',
  ])('rejects unsupported or incomplete source %#', async (source) => {
    expect(await validateOpenUISource(source)).toMatchObject({ valid: false });
  });

  it('limits UTF-8 bytes rather than JavaScript code units', async () => {
    const source = 'root = Stack([TextContent("' +
      'ä'.repeat(OPENUI_MAX_SOURCE_BYTES / 2) + '")])';
    expect(source.length).toBeLessThan(OPENUI_MAX_SOURCE_BYTES);
    expect(await validateOpenUISource(source)).toMatchObject({
      valid: false,
      code: 'too-large',
    });
  });

  it('accepts 512 statements and rejects 513 before mounting', async () => {
    const declarations = Array.from(
      { length: 511 },
      (_, index) => 'value' + index + ' = ' + index
    );
    const atLimit = [MINIMAL_SOURCE, ...declarations].join('\n');
    expect(await validateOpenUISource(atLimit)).toEqual({ valid: true });
    expect(await validateOpenUISource(atLimit + '\nextra = 0')).toMatchObject({
      valid: false,
      code: 'too-complex',
    });
  });

  it('bounds expanded aliases before rendering without expanding them in React', async () => {
    const declarations = ['leaf = TextContent("x")'];
    let previous = 'leaf';
    for (let index = 0; index < 40; index += 1) {
      const name = 'part' + index;
      declarations.push(name + ' = Stack([' + previous + ', ' + previous + '])');
      previous = name;
    }
    declarations.push('root = Stack([' + previous + '])');
    expect(await validateOpenUISource(declarations.join('\n'))).toMatchObject({
      valid: false,
      code: 'too-complex',
    });
  });

  it('bounds binding expansion inside display expressions before evaluation', async () => {
    const declarations = ['$note = "' + 'x'.repeat(32768) + '"'];
    let previous = '$note';
    for (let index = 0; index < 8; index += 1) {
      const name = 'text' + index;
      declarations.push(name + ' = ' + previous + ' + ' + previous);
      previous = name;
    }
    declarations.push('root = Stack([TextContent(' + previous + ')])');
    expect(await validateOpenUISource(declarations.join('\n'))).toMatchObject({
      valid: false,
      code: 'too-complex',
    });
  });

  it('limits expanded local action plans', async () => {
    const buttons = Array.from(
      { length: 33 },
      () => 'Button("Reset", @Reset($note))'
    );
    const source = 'root = Stack([' + buttons.join(', ') + '])\n$note = ""';
    expect(await validateOpenUISource(source)).toMatchObject({
      valid: false,
      code: 'too-complex',
    });
  });

  it('bounds deeply nested input before invoking the recursive parser', async () => {
    const source = 'root = Stack([' + '['.repeat(65) + '0' +
      ']'.repeat(65) + '])';
    expect(await validateOpenUISource(source)).toMatchObject({
      valid: false,
      code: 'too-complex',
    });
  });

  it('returns no source, parser diagnostics, or input values in failures', async () => {
    const result = await validateOpenUISource(
      'root = Stack([UnknownComponent("private-value")])'
    );
    expect(JSON.stringify(result)).not.toContain('private-value');
    expect(JSON.stringify(result)).not.toContain('UnknownComponent');
  });
});
