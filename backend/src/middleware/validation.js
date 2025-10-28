const { validationResult } = require('express-validator');
const { ValidationError } = require('./errorHandler');

// Middleware to handle validation results
const validate = (req, res, next) => {
  // const errors = validationResult(req);

  // console.log("=============================================")
  // console.log("errors : ",errors)
  // console.log("=============================================")
  
  // if (!errors.isEmpty()) {
  //   const errorMessages = errors.array().map(error => ({
  //     field: error.path || error.param,
  //     message: error.msg,
  //     value: error.value
  //   }));

  //   throw new ValidationError('Validation failed', errorMessages);
  // }
  
  next();
};

module.exports = { validate };
