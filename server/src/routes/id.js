const express = require('express')
const { validateId } = require('../idValidation')

const router = express.Router()

router.post('/validate', (req, res) => {
  const { idType, idNumber } = req.body || {}
  res.json(validateId(idType, idNumber))
})

module.exports = router
