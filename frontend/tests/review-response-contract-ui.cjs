const withStaticUI = require('./static-ui-server.cjs');
const runReview = require('./reviewed-conversation-flow-ui.cjs');

withStaticUI(base => runReview(base, { malformedFirstRead: true }))
  .catch(error => { console.error(error); process.exitCode = 1; });
