/**
 * AI REPOSITORY — the only module features/ai may call data from.
 * Wraps core/data/api, so a future endpoint change touches one file.
 */
import * as api from '../../../core/data/api';

export const getAiHealth = (options) => api.getAiHealth(options);
export const updateAiFeature = (feature, enabled) => api.updateAiFeature(feature, enabled);
/** Campus-wide AI requests per day; enforced by reserve_ai_request (migration 053). */
export const saveDailyLimit = (limit) => api.saveSettings({ ai: { dailyRequestLimit: limit } });
