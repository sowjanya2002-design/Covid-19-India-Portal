const express = require('express')
const path = require('path')
const sqlite3 = require('sqlite3')
const {open} = require('sqlite')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const dbPath = path.join(__dirname, 'covid19IndiaPortal.db')
const app = express()
app.use(express.json())
let db = null

const initializeDBAndServer = async () => {
  try {
    db = await open({filename: dbPath, driver: sqlite3.Database})
    app.listen(3000, () => {
      console.log('Server Running at http://localhost:3000/')
    })
  } catch (e) {
    console.log(`DB Error: ${e.message}`)
    process.exit(-1)
  }
}
initializeDBAndServer()
module.exports = app

// API 1 login
app.post('/users/', async (request, response) => {
  const {username, name, password, gender, location} = request.body
  const hashedPassword = await bcrypt.hash(request.body.password, 10)
  const selectUserQuery = `SELECT * FROM user WHERE username = '${username}'`
  const dbUser = await db.get(selectUserQuery)
  if (dbUser === undefined) {
    const createUserQuery = `
      INSERT INTO 
        user (username, name, password, gender, location) 
      VALUES 
        (
          '${username}', 
          '${name}',
          '${hashedPassword}', 
          '${gender}',
          '${location}'
        )`
    await db.run(createUserQuery)
    response.send(`User created successfully`)
  } else {
    response.status(400)
    response.send('User already exists')
  }
})

// User login API

app.post('/login/', async (request, response) => {
  const {username, password} = request.body
  const selectUserQuery = `SELECT * FROM user WHERE username = '${username}'`
  const dbUser = await db.get(selectUserQuery)
  if (dbUser === undefined) {
    response.status(400)
    response.send('Invalid user')
  } else {
    const isPasswordMatched = await bcrypt.compare(password, dbUser.password)
    if (isPasswordMatched === true) {
      const payload = {
        username: username,
      }
      const jwtToken = jwt.sign(payload, 'ededexnsdeded')
      response.send({jwtToken})
    } else {
      response.status(400)
      response.send('Invalid password')
    }
  }
})
// middle ware function
const authenticateToken = (request, response, next) => {
  const authHeader = request.headers.authorization

  if (authHeader === undefined) {
    response.status(401)
    response.send('Invalid JWT Token')
  } else {
    const token = authHeader.split(' ')[1]

    jwt.verify(token, 'ededexnsdeded', (error, payload) => {
      if (error) {
        response.status(401)
        response.send('Invalid JWT Token')
      } else {
        request.username = payload.username
        next()
      }
    })
  }
}
// API 2 get all states
app.get('/states/', authenticateToken, async (request, response) => {
  const getStatesQuery = `
  SELECT 
  state_id AS stateId,
  state_name AS stateName,
  population
  FROM state 
  ORDER BY state_id;`
  const stateArray = await db.all(getStatesQuery)
  response.send(stateArray)
})

// API 3 get one state

app.get('/states/:stateId/', authenticateToken, async (request, response) => {
  const {stateId} = request.params
  const getStatesQuery = `
  SELECT 
  state_id AS stateId,
  state_name AS stateName,
  population
  FROM state 
  WHERE state_id = '${stateId}';`
  const stateArray = await db.get(getStatesQuery)
  response.send(stateArray)
})

// API 4 add district
app.post('/districts/', authenticateToken, async (request, response) => {
  const {districtName, stateId, cases, cured, active, deaths} = request.body
  const addDistrictQuery = `
   INSERT INTO district (district_name, state_id, cases, cured, active, deaths)
    VALUES (
    '${districtName}',
    ${stateId}, 
    ${cases},
    ${cured}, 
    ${active},
    ${deaths});`
  await db.run(addDistrictQuery)
  response.send('District Successfully Added')
})

// API 5 GET district in district id
app.get(
  '/districts/:districtId/',
  authenticateToken,
  async (request, response) => {
    const {districtId} = request.params
    const getDistrictQuery = `SELECT 
  district_id AS districtId, 
  district_name AS districtName, 
  state_id AS stateId ,
  cases,
  cured,
  active, 
  deaths
  FROM district 
  WHERE district_id = '${districtId}';`
    const districtArray = await db.get(getDistrictQuery)
    response.send(districtArray)
  },
)

// API 6 delete the didtrict id
app.delete(
  '/districts/:districtId/',
  authenticateToken,
  async (request, response) => {
    const {districtId} = request.params

    const deleteDistrictQuery = `
    DELETE FROM district
    WHERE district_id = ${districtId};
  `

    await db.run(deleteDistrictQuery)
    response.send('District Removed')
  },
)

// API 7 put updeted district in district_id

app.put(
  '/districts/:districtId/',
  authenticateToken,
  async (request, response) => {
    const {districtId} = request.params

    const {districtName, stateId, cases, cured, active, deaths} = request.body

    const updateDistrictQuery = `
    UPDATE district
    SET
      district_name = '${districtName}',
      state_id = ${stateId},
      cases = ${cases},
      cured = ${cured},
      active = ${active},
      deaths = ${deaths}
    WHERE district_id = ${districtId};
  `

    await db.run(updateDistrictQuery)
    response.send('District Details Updated')
  },
)

// API 8 get state status

app.get(
  '/states/:stateId/stats/',
  authenticateToken,
  async (request, response) => {
    const {stateId} = request.params

    const getStateStatsQuery = `
    SELECT
      SUM(cases) AS totalCases,
      SUM(cured) AS totalCured,
      SUM(active) AS totalActive,
      SUM(deaths) AS totalDeaths
    FROM district
    WHERE state_id = ${stateId};
  `

    const stateStats = await db.get(getStateStatsQuery)
    response.send(stateStats)
  },
)
