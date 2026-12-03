import type { Database } from '../../../platform/database/database.js';
import { logger } from '../../../platform/logging/logger.js';

export async function recordAuctionExportAttempt(
  database: Database,
  taskId: number,
  processedAt: Date | null,
): Promise<void> {
  try {
    await database.pool.execute(
      `UPDATE notification_outbox SET attempts = attempts + 1, processed_at = ?, last_error = ?
       WHERE task_instance_id = ? AND event_type = 'AUCTION_RESULT_EXPORT_REQUESTED'
         AND processed_at IS NULL`,
      [processedAt, processedAt ? null : 'AUCTION_EXPORT_UNCONFIRMED', taskId],
    );
  } catch {
    logger.error('auction_export.audit_update_failed', new Error('Outbox update failed'), { taskId });
  }
}

export async function exportAuctionResult(database: Database, taskId: number): Promise<void> {
  const connection = await database.pool.getConnection();
  try {
    await connection.query({ sql: 'CALL export_auction_result(?)', timeout: 30_000 }, [taskId]);
  } catch (error) {
    connection.destroy();
    throw error;
  }
  connection.release();
}
