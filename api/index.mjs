import { handleApiRequest } from '../server/index.mjs';

export default async function handler(req, res) {
  return handleApiRequest(req, res);
}
