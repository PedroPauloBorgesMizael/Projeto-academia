import { BaseRepository } from './BaseRepository.js';
import { STORES } from '../database/db.js';

export class SettingsRepository extends BaseRepository {
  constructor() {
    super(STORES.SETTINGS);
  }

  async getGlobalSetting(key, defaultValue = null) {
    const record = await this.getById(`global:${key}`);
    return record ? record.value : defaultValue;
  }

  async setGlobalSetting(key, value) {
    return this.put({
      id: `global:${key}`,
      profileId: null,
      key,
      value
    });
  }

  async getProfileSetting(profileId, key, defaultValue = null) {
    if (!profileId) return defaultValue;
    const record = await this.getById(`${profileId}:${key}`);
    return record ? record.value : defaultValue;
  }

  async setProfileSetting(profileId, key, value) {
    if (!profileId) throw new Error('profileId é obrigatório para salvar setting de perfil.');
    return this.put({
      id: `${profileId}:${key}`,
      profileId,
      key,
      value
    });
  }

  async getActiveProfileId() {
    return this.getGlobalSetting('activeProfileId', null);
  }

  async setActiveProfileId(profileId) {
    return this.setGlobalSetting('activeProfileId', profileId);
  }
}
