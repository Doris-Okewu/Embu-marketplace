// Vercel entry point.
//
// The platform imports this file and calls the exported handler for every
// request that vercel.json routes here. server.js builds the same Express app
// it always did and, seeing process.env.VERCEL, skips app.listen().
//
// Running locally still goes through `npm start`, which runs server.js
// directly and does listen. One app, two ways in.

module.exports = require('../server.js');
