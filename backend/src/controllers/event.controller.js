import { asyncHandler } from '../utils/asyncHandler';
import { eventService } from '../services/event.service';
export const ingestEvents = asyncHandler(async (req, res) => {
  const result = await eventService.ingest(req.body);
  res.status(202).json({
    success: true,
    ...result
  });
});