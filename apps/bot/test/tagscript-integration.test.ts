import { describe, expect, it } from 'vitest';
import { parse, runTag, createContext } from '@betterbot/tagscript';

describe('integración de TagScript con triggers', () => {
  it('valida la sintaxis de una respuesta de trigger', () => {
    const { issues } = parse('Hola {user}, bienvenido a {server}');
    expect(issues).toHaveLength(0);
  });

  it('detecta respuestas inválidas antes de guardarlas', () => {
    const { issues } = parse('Hola {upper:sin cerrar');
    expect(issues.length).toBeGreaterThan(0);
  });

  it('ejecuta la respuesta con el contexto del mensaje', () => {
    const result = runTag(
      'Hola {user}, eres el miembro {server(members)}',
      createContext({ userName: 'Ana', memberCount: 12 }),
    );
    expect(result.output).toBe('Hola Ana, eres el miembro 12');
  });

  it('permite borrar el mensaje original desde el trigger', () => {
    const result = runTag('{delete}Respuesta', createContext());
    expect(result.sideEffects).toContainEqual({ type: 'delete' });
    expect(result.output).toBe('Respuesta');
  });
});

describe('contexto de mensaje', () => {
  it('usa el contenido del mensaje como argumentos', () => {
    const result = runTag('{args}', createContext({ args: 'hola bot' }));
    expect(result.output).toBe('hola bot');
  });

  it('menciona al autor del mensaje', () => {
    const result = runTag('{mention}', createContext({ userId: '999' }));
    expect(result.output).toBe('<@999>');
  });
});
