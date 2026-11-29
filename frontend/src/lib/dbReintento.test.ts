import { describe, expect, it, vi } from 'vitest';
import { conectarConReintento, esErrorDeConexion } from './dbReintento';

describe('esErrorDeConexion', () => {
  it('reconoce los errores de conexión transitorios (BD despertando)', () => {
    expect(esErrorDeConexion(new Error('Connection terminated due to connection timeout'))).toBe(true);
    expect(esErrorDeConexion(new Error('timeout exceeded when trying to connect'))).toBe(true);
    expect(esErrorDeConexion(Object.assign(new Error('x'), { code: 'ECONNRESET' }))).toBe(true);
    expect(esErrorDeConexion(Object.assign(new Error('x'), { code: '57P03' }))).toBe(true);
  });
  it('no reintenta errores de SQL ni de credenciales', () => {
    expect(esErrorDeConexion(Object.assign(new Error('duplicate key'), { code: '23505' }))).toBe(false);
    expect(esErrorDeConexion(Object.assign(new Error('password authentication failed'), { code: '28P01' }))).toBe(false);
  });
});

describe('conectarConReintento', () => {
  const sinEspera = () => Promise.resolve();

  it('reintenta una vez si la conexión falla por un error transitorio', async () => {
    const conectar = vi.fn()
      .mockRejectedValueOnce(new Error('Connection terminated due to connection timeout'))
      .mockResolvedValueOnce('cliente');
    await expect(conectarConReintento(conectar, sinEspera)).resolves.toBe('cliente');
    expect(conectar).toHaveBeenCalledTimes(2);
  });

  it('si el reintento también falla, propaga el error', async () => {
    const conectar = vi.fn().mockRejectedValue(new Error('Connection terminated unexpectedly'));
    await expect(conectarConReintento(conectar, sinEspera)).rejects.toThrow('terminated');
    expect(conectar).toHaveBeenCalledTimes(2);
  });

  it('no reintenta un error que no es de conexión', async () => {
    const conectar = vi.fn().mockRejectedValue(Object.assign(new Error('password authentication failed'), { code: '28P01' }));
    await expect(conectarConReintento(conectar, sinEspera)).rejects.toThrow('password');
    expect(conectar).toHaveBeenCalledTimes(1);
  });
});
