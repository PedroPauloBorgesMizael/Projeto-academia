import { BaseRepository } from './BaseRepository.js';
import { STORES } from '../database/db.js';
import { generateUUID } from '../utils/uuid.js';

export class ReportRepository extends BaseRepository {
  constructor() {
    super(STORES.WEEKLY_REPORTS);
  }

  async saveWeeklyReport(profileId, reportData) {
    if (!profileId) throw new Error('profileId obrigatório.');
    const reportId = reportData.id || reportData.reportId || generateUUID();
    const now = new Date().toISOString();

    const report = {
      ...reportData,
      id: reportId,
      reportId,
      profileId,
      generatedAt: reportData.generatedAt || now
    };

    await this.put(report);
    return report;
  }

  async getReportsHistory(profileId) {
    const list = await this.getAllByProfile(profileId);
    return list.sort((a, b) => new Date(b.generatedAt) - new Date(a.generatedAt));
  }
}
