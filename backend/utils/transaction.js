const mongoose = require("mongoose");
const { HttpError } = require("./validation");
async function transaction(work, { retryDuplicate = false } = {}) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await mongoose.connection.transaction(work);
    } catch (error) {
      if (error.code === 20 || /Transaction numbers are only allowed/i.test(error.message)) {
        throw new HttpError(503, "This operation requires MongoDB Atlas or a replica set. No changes were saved.");
      }
      if (!retryDuplicate || error.code !== 11000 || attempt === 3) throw error;
    }
  }
}
module.exports = transaction;
