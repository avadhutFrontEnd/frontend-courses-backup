// #region sqsHandler
// AWS Lambda reading from SQS. Returning the failed ids makes SQS retry only those messages.
export function createHandler({ processMessage, logger = console }) {
  return async function handler(event) {
    const results = await Promise.allSettled(
      event.Records.map(async (record) => processMessage(JSON.parse(record.body), record.messageId)));

    const batchItemFailures = [];
    results.forEach((result, i) => {
      if (result.status === 'rejected') {
        logger.error({ messageId: event.Records[i].messageId, error: result.reason.message });
        batchItemFailures.push({ itemIdentifier: event.Records[i].messageId });
      }
    });
    return { batchItemFailures }; // needs ReportBatchItemFailures on the event source mapping
  };
}
// #endregion
