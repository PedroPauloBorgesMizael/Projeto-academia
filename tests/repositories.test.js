import { describe, it, expect, beforeEach } from 'vitest';
import { hashPin, verifyPin, encryptData, decryptData } from '../js/security/crypto.js';
import { ProfileRepository } from '../js/repositories/ProfileRepository.js';
import { PlanRepository } from '../js/repositories/PlanRepository.js';
import { WorkoutSessionRepository } from '../js/repositories/WorkoutSessionRepository.js';
import { closeDatabase } from '../js/database/db.js';

describe('Módulo de Criptografia e Segurança (Web Crypto API)', () => {
  it('deve derivar hash com salt aleatório e validar PIN corretamente', async () => {
    const pin = '1234';
    const security = await hashPin(pin);

    expect(security.hash).toBeDefined();
    expect(security.salt).toBeDefined();
    expect(security.iterations).toBe(100000);

    const isValid = await verifyPin(pin, security.hash, security.salt, security.iterations);
    expect(isValid).toBe(true);

    const isInvalid = await verifyPin('9999', security.hash, security.salt, security.iterations);
    expect(isInvalid).toBe(false);
  });

  it('deve criptografar e decriptografar dados com AES-GCM 256 bits', async () => {
    const secretPayload = { message: 'Dados confidenciais de treino', val: 42 };
    const password = 'senha-forte-backup-123';

    const encrypted = await encryptData(secretPayload, password);
    expect(encrypted.ciphertext).toBeDefined();
    expect(encrypted.iv).toBeDefined();
    expect(encrypted.salt).toBeDefined();

    const decrypted = await decryptData(
      encrypted.ciphertext,
      encrypted.iv,
      encrypted.salt,
      password,
      encrypted.iterations
    );

    expect(decrypted).toEqual(secretPayload);
  });

  it('deve rejeitar decriptografia com senha incorreta', async () => {
    const secretPayload = { msg: 'teste' };
    const encrypted = await encryptData(secretPayload, 'senha-correta');

    await expect(
      decryptData(
        encrypted.ciphertext,
        encrypted.iv,
        encrypted.salt,
        'senha-errada',
        encrypted.iterations
      )
    ).rejects.toThrow();
  });
});

describe('Isolamento de Perfis e Repositórios', () => {
  beforeEach(() => {
    closeDatabase();
  });

  it('deve criar perfis independentes e isolar dados estritamente por profileId', async () => {
    const profileRepo = new ProfileRepository();
    const planRepo = new PlanRepository();

    // Criar Perfil A e Perfil B
    const profA = await profileRepo.createProfile({ displayName: 'Atleta A' }, '1111');
    const profB = await profileRepo.createProfile({ displayName: 'Atleta B' });

    expect(profA.hasPin).toBe(true);
    expect(profB.hasPin).toBe(false);

    // Adiciona ficha para o Perfil A
    const planA = await planRepo.savePlan(profA.id, {
      name: 'Ficha do Atleta A',
      days: [{ id: 'd1', name: 'Treino A', sequence: 1, exercises: [] }]
    });

    // Adiciona ficha para o Perfil B
    const planB = await planRepo.savePlan(profB.id, {
      name: 'Ficha do Atleta B',
      days: [{ id: 'd1', name: 'Treino B', sequence: 1, exercises: [] }]
    });

    // Consulta fichas do Atleta A -> NÃO DEVE conter a ficha do Atleta B
    const plansOfA = await planRepo.getAllByProfile(profA.id);
    expect(plansOfA.length).toBe(1);
    expect(plansOfA[0].name).toBe('Ficha do Atleta A');

    // Consulta fichas do Atleta B -> NÃO DEVE conter a ficha do Atleta A
    const plansOfB = await planRepo.getAllByProfile(profB.id);
    expect(plansOfB.length).toBe(1);
    expect(plansOfB[0].name).toBe('Ficha do Atleta B');

    // Tentar consultar sem profileId deve lançar erro explícito
    await expect(planRepo.getAllByProfile(null)).rejects.toThrow(/profileId é obrigatório/);
  });

  it('deve realizar exclusão em cascata do perfil sem afetar outros perfis', async () => {
    const profileRepo = new ProfileRepository();
    const planRepo = new PlanRepository();

    const profA = await profileRepo.createProfile({ displayName: 'Para Excluir' });
    const profB = await profileRepo.createProfile({ displayName: 'Para Manter' });

    await planRepo.savePlan(profA.id, { name: 'Ficha A' });
    await planRepo.savePlan(profB.id, { name: 'Ficha B' });

    // Exclui em cascata Perfil A
    await profileRepo.deleteProfileCascade(profA.id);

    // Perfil A não existe mais
    const checkA = await profileRepo.getById(profA.id);
    expect(checkA).toBeUndefined();

    // Fichas do Perfil A sumiram
    const plansA = await planRepo.getAllByProfile(profA.id);
    expect(plansA.length).toBe(0);

    // Perfil B e suas fichas permanecem intactos!
    const checkB = await profileRepo.getById(profB.id);
    expect(checkB).toBeDefined();
    expect(checkB.displayName).toBe('Para Manter');
    const plansB = await planRepo.getAllByProfile(profB.id);
    expect(plansB.length).toBe(1);
  });
});
