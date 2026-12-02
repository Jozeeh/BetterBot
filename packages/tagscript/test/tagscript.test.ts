import { describe, expect, it } from 'vitest';
import { parse, runTag, createContext, isTruthy } from '../src/index';

function run(source: string, context = {}) {
  return runTag(source, createContext(context)).output;
}

describe('parser', () => {
  it('separa texto de bloques', () => {
    const { nodes } = parse('Hola {user}');
    expect(nodes).toHaveLength(2);
    expect(nodes[0]?.type).toBe('text');
    expect(nodes[1]?.type).toBe('block');
  });

  it('reconoce parámetros', () => {
    const { nodes } = parse('{user(name)}');
    const block = nodes[0];
    expect(block?.type).toBe('block');
    if (block?.type === 'block') {
      expect(block.params).toEqual(['name']);
    }
  });

  it('anida bloques en el contenido', () => {
    const { nodes } = parse('{upper:Hola {user}}');
    const block = nodes[0];
    expect(block?.type).toBe('block');
    if (block?.type === 'block') {
      expect(block.payload.length).toBeGreaterThan(1);
    }
  });

  it('admite llaves escapadas', () => {
    const { nodes } = parse('\\{texto\\}');
    expect(nodes[0]?.type).toBe('text');
  });

  it('informa de bloques sin cerrar', () => {
    const { issues } = parse('{upper:hola');
    expect(issues.length).toBeGreaterThan(0);
  });

  it('no falla con texto sin bloques', () => {
    const { nodes, issues } = parse('solo texto');
    expect(nodes).toHaveLength(1);
    expect(issues).toHaveLength(0);
  });
});

describe('bloques de texto', () => {
  it('convierte a mayúsculas y minúsculas', () => {
    expect(run('{upper:hola}')).toBe('HOLA');
    expect(run('{lower:HOLA}')).toBe('hola');
  });

  it('invierte el texto', () => {
    expect(run('{reverse:abc}')).toBe('cba');
  });

  it('mide la longitud', () => {
    expect(run('{len:hola}')).toBe('4');
  });

  it('reemplaza texto', () => {
    expect(run('{replace(mundo|amigo):hola mundo}')).toBe('hola amigo');
  });

  it('recorta texto', () => {
    expect(run('{slice(0|4):programacion}')).toBe('prog');
  });

  it('codifica para URL', () => {
    expect(run('{urlencode:a b}')).toBe('a%20b');
  });

  it('capitaliza palabras', () => {
    expect(run('{title:hola mundo}')).toBe('Hola Mundo');
  });
});

describe('contexto', () => {
  it('expone los argumentos', () => {
    expect(run('{args}', { args: 'hola' })).toBe('hola');
  });

  it('menciona al autor', () => {
    expect(run('{mention}', { userId: '123' })).toBe('<@123>');
  });

  it('expone el nombre del servidor y sus miembros', () => {
    expect(run('{server}', { serverName: 'Mi servidor' })).toBe('Mi servidor');
    expect(run('{server(members)}', { memberCount: 42 })).toBe('42');
  });

  it('expone datos del canal', () => {
    expect(run('{channel(id)}', { channelId: '999' })).toBe('999');
    expect(run('{channel(mention)}', { channelId: '999' })).toBe('<#999>');
  });

  it('expone el identificador de usuario', () => {
    expect(run('{user(id)}', { userId: 'abc' })).toBe('abc');
  });
});

describe('matemáticas', () => {
  it('suma y resta', () => {
    expect(run('{math:2 + 3}')).toBe('5');
    expect(run('{math:10 - 4}')).toBe('6');
  });

  it('respeta la precedencia', () => {
    expect(run('{math:2 + 3 * 4}')).toBe('14');
  });

  it('admite paréntesis', () => {
    expect(run('{math:(2 + 3) * 4}')).toBe('20');
  });

  it('no divide por cero bruscamente', () => {
    expect(run('{math:5 / 0}')).toBe('0');
  });

  it('genera un rango', () => {
    expect(run('{range(1|3)}')).toBe('1, 2, 3');
  });

  it('convierte a ordinal', () => {
    expect(run('{ord:1}')).toBe('1st');
    expect(run('{ord:2}')).toBe('2nd');
    expect(run('{ord:11}')).toBe('11th');
  });
});

describe('lógica', () => {
  it('evalúa una condición verdadera', () => {
    expect(run('{if(hola):sí}')).toBe('sí');
  });

  it('evalúa una condición falsa con else', () => {
    expect(run('{if(false):sí{else:no}}')).toBe('no');
  });

  it('evalúa una condición falsa sin else', () => {
    expect(run('{if(false):sí}')).toBe('');
  });

  it('combina con and y or', () => {
    expect(run('{and:true|true}')).toBe('true');
    expect(run('{and:true|false}')).toBe('false');
    expect(run('{or:false|true}')).toBe('true');
  });

  it('niega con not', () => {
    expect(run('{not:false}')).toBe('true');
  });

  it('anida un bloque dentro de una condición', () => {
    expect(run('{if({user(id)}):conectado}', { userId: '42' })).toBe('conectado');
  });
});

describe('efectos secundarios', () => {
  it('solicita borrar el mensaje', () => {
    const result = runTag('{delete}', createContext());
    expect(result.sideEffects).toContainEqual({ type: 'delete' });
  });

  it('solicita reaccionar', () => {
    const result = runTag('{react:⭐}', createContext());
    expect(result.sideEffects).toContainEqual({ type: 'react', emoji: '⭐' });
  });

  it('solicita enviar un mensaje', () => {
    const result = runTag('{send:hola}', createContext());
    expect(result.sideEffects).toContainEqual({ type: 'send', content: 'hola' });
  });

  it('no emite salida para bloques de acción', () => {
    expect(run('{delete}')).toBe('');
  });
});

describe('límites de ejecución', () => {
  it('corta la salida cuando supera el máximo', () => {
    const result = runTag('{random:a}', createContext(), { maxOutput: 5 });
    expect(result.output.length).toBeLessThanOrEqual(5);
  });

  it('marca la ejecución como excedida con demasiados bloques', () => {
    const source = '{upper:a}'.repeat(50);
    const result = runTag(source, createContext(), { maxBlocks: 5 });
    expect(result.exceeded).toBe(true);
  });
});

describe('isTruthy', () => {
  it('reconoce valores verdaderos', () => {
    expect(isTruthy('hola')).toBe(true);
    expect(isTruthy('true')).toBe(true);
  });

  it('reconoce valores falsos', () => {
    expect(isTruthy('')).toBe(false);
    expect(isTruthy('false')).toBe(false);
    expect(isTruthy('0')).toBe(false);
  });
});
