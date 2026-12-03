/**
 * Commands Index - Exports all command modules
 */

const general = require('./general');
const moderation = require('./moderation');
const reactionrole = require('./reactionrole');
const owner = require('./owner');
const utility = require('./utility');
const slash = require('./slash');
const components = require('./components');

module.exports = {
  general,
  moderation,
  reactionrole,
  owner,
  utility,
  slash,
  components,
  
  // Combined command map for easy prefix command handling
  allCommands: {
    ...general,
    ...moderation,
    ...reactionrole,
    ...owner,
    ...utility
  }
};