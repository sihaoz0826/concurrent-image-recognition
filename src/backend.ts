import express from 'express'
import {newVisionAPI} from './visionapi.js'
import {JobData, JobStatus} from './jobdata.js'
import bodyParser from 'body-parser'
import {Connections} from './connections.js'
import {newWikipediaAPI} from './wikipediaapi.js'
import {v4} from 'uuid'

function smilingFacesBackend(connections: Connections): express.Express {
    const app = express()

    // this call tells express to serve all the static pages from the frontend/build folder at /
    app.use(express.static('frontend/build'))

    const noTopicNameError = new JobStatus(v4()).setError('No topic provided')

    const status = new Map<string, JobData>()
    const wikipediaAPI = newWikipediaAPI(connections)
    const visionAPI = newVisionAPI(connections)
    
    // Track active jobs (shared across all requests)
    let activeJobs = 0

    /**
     * API to create a new job.
     * Receives a JSON object with the topic name and whether to include neighbors.
     */
    app.post('/job', bodyParser.json(), (req, res) => {
        console.log('job request received')
        // console.log(req.body)
        if (!req?.body?.name) {
            res.status(400).send(JSON.stringify(noTopicNameError))
            return
        }
        
        // Check if we're at the job limit (5 concurrent jobs)
        if (activeJobs >= 5) {
            res.status(503).send(JSON.stringify({ error: 'Too many concurrent jobs. Please try again later.' }))
            return
        }
        
        // Increment active jobs counter
        activeJobs++
        
        const jobData: JobStatus = new JobStatus(v4())
        const topic: string = req.body.name
        const withNeighbors: boolean = req.body.withNeighbors
        
        // Store job immediately (before processing)
        status.set(jobData.id, jobData)
        
        // Return 202 immediately with done=false (don't wait for processing)
        res.status(202).send(JSON.stringify(jobData))
        
        // Process job in background (non-blocking)
        process.nextTick(async () => {
            try {
                // Step 1: Get and process main topic images immediately
                const mainImages = await wikipediaAPI.getImageLinksFromTopic(topic, jobData)
                await visionAPI.detectAllFaces(mainImages, jobData)
                
                // Step 2: If withNeighbors, process neighbors incrementally
                if (withNeighbors) {
                    // Get the list of neighbor topics first
                    const neighbors = await wikipediaAPI.getTopicsThatLinkTo(topic)
                    
                    // Start all neighbor image fetches concurrently
                    const neighborImagePromises = neighbors.map(neighbor => 
                        wikipediaAPI.getImageLinksFromTopic(neighbor, jobData)
                    )
                    
                    // Process images as soon as each neighbor's images are ready
                    // All fetches started concurrently, but we process results incrementally
                    for (const imagePromise of neighborImagePromises) {
                        const neighborImages = await imagePromise
                        // Process these images immediately, don't wait for other neighbors
                        await visionAPI.detectAllFaces(neighborImages, jobData)
                    }
                }
                
                console.log(`job ${jobData.id} done`)
                jobData.done = true
            } catch (error) {
                if (error instanceof Error) {
                    jobData.error = error.message
                } else {
                    jobData.error = String(error)
                }
                jobData.done = true
                console.error(`Job ${jobData.id} failed:`, error)
            } finally {
                // Always decrement active jobs counter when job completes (success or error)
                activeJobs--
            }
        })
    })

    /**
     * returns the status of a specific job.
     * completed jobs are deleted after returning the status
     */
    app.get('/job/:id', (req, res) => {
        const jobId = req.params.id
        const jobStatus: JobData | undefined = status.get(jobId)

        if (jobStatus != null) res.send(JSON.stringify(jobStatus))
        else res.status(404).send(`{"error": "Job ${jobId} not found"}`)

        if (jobStatus?.done) status.delete(jobId)
    })

    return app
}

export {smilingFacesBackend}
