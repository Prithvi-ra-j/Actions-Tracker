import { dbGet, dbGetAll } from './db.js';
import { saveWorkoutSession } from './bodyTrackingRepository.js';

export async function addGymSession(session) {
  const savedSession = await saveWorkoutSession(session);
  return savedSession.id;
}

export async function getGymSession(id) {
  return await dbGet('gymSessions', id);
}

export async function getAllGymSessions() {
  return await dbGetAll('gymSessions');
}
