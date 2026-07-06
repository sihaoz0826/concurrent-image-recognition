import { Connections, GoogleFaceAnnotations } from './connections.js'
import pLimit from 'p-limit'

// Module-level limiter for Wikipedia requests (max 5 concurrent)
const wikipediaLimit = pLimit(5)

// Module-level limiter for Google API requests (max 5 concurrent)
const googleLimit = pLimit(5)


/**
 * Retry wrapper that retries a function up to maxRetries times with a delay between attempts
 * @param fn - The async function to retry
 * @param maxRetries - Maximum number of retries (default 2, so 3 total attempts)
 * @param delayMs - Delay in milliseconds between retries (default 1000ms)
 * @returns Promise that resolves with the result or rejects after all retries fail
 */
async function withRetry<T>(
    fn: () => Promise<T>,
    maxRetries: number = 2,
    delayMs: number = 1000
): Promise<T> {
    let lastError: Error | undefined
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await fn()
        } catch (error) {
            lastError = error instanceof Error ? error : new Error(String(error))
            
            // If this was the last attempt, throw the error
            if (attempt === maxRetries) {
                throw lastError
            }
            
            // Wait before retrying (except on the last attempt)
            await new Promise(resolve => setTimeout(resolve, delayMs))
        }
    }
    
    // This should never be reached, but TypeScript needs it
    throw lastError || new Error('Retry failed')
}

/**
 * Wraps the callback-based httpGet into a Promise
 * @param connections - The Connections object
 * @param url - The URL to fetch
 * @param timeout - Request timeout in milliseconds
 * @returns Promise that resolves with the response body or rejects with an error
 */
export async function promisifyHttpGet(
    connections: Connections,
    url: string,
    timeout: number
): Promise<string> {
    return new Promise((resolve, reject) => {
        connections.httpGet(url, timeout, (result, error) => {
            if (error) {
                reject(error)
            } else if (result === undefined) {
                reject(new Error('No result returned from httpGet'))
            } else {
                resolve(result)
            }
        })
    })
}

/**
 * Wraps the callback-based httpGet into a Promise with retry logic
 * @param connections - The Connections object
 * @param url - The URL to fetch
 * @param timeout - Request timeout in milliseconds
 * @returns Promise that resolves with the response body or rejects with an error
 */
async function promisifyHttpGetWithRetry(
    connections: Connections,
    url: string,
    timeout: number
): Promise<string> {
    return withRetry(() => promisifyHttpGet(connections, url, timeout))
}

/**
 * Wraps the callback-based httpGet into a Promise with Wikipedia concurrency limiting and retry
 * @param connections - The Connections object
 * @param url - The URL to fetch
 * @param timeout - Request timeout in milliseconds
 * @returns Promise that resolves with the response body or rejects with an error
 */
export async function limitedPromisifyHttpGet(
    connections: Connections,
    url: string,
    timeout: number
): Promise<string> {
    return wikipediaLimit(() => promisifyHttpGetWithRetry(connections, url, timeout))
}

/**
 * Wraps the callback-based detectFaces into a Promise
 * @param connections - The Connections object
 * @param imageUrl - The image URL to analyze
 * @param timeout - Request timeout in milliseconds
 * @returns Promise that resolves with face annotations or rejects with an error
 */
export async function promisifyDetectFaces(
    connections: Connections,
    imageUrl: string,
    timeout: number
): Promise<GoogleFaceAnnotations> {
    return new Promise((resolve, reject) => {
        connections.detectFaces(imageUrl, timeout, (result, error) => {
            if (error) {
                reject(error)
            } else {
                // result can be undefined/null which is valid for GoogleFaceAnnotations
                resolve(result)
            }
        })
    })
}

/**
 * Wraps the callback-based detectFaces into a Promise with retry logic
 * @param connections - The Connections object
 * @param imageUrl - The image URL to analyze
 * @param timeout - Request timeout in milliseconds
 * @returns Promise that resolves with face annotations or rejects with an error
 */
async function promisifyDetectFacesWithRetry(
    connections: Connections,
    imageUrl: string,
    timeout: number
): Promise<GoogleFaceAnnotations> {
    return withRetry(() => promisifyDetectFaces(connections, imageUrl, timeout))
}

/**
 * Wraps the callback-based detectFaces into a Promise with Google API concurrency limiting and retry
 * @param connections - The Connections object
 * @param imageUrl - The image URL to analyze
 * @param timeout - Request timeout in milliseconds
 * @returns Promise that resolves with face annotations or rejects with an error
 */
export async function limitedPromisifyDetectFaces(
    connections: Connections,
    imageUrl: string,
    timeout: number
): Promise<GoogleFaceAnnotations> {
    return googleLimit(() => promisifyDetectFacesWithRetry(connections, imageUrl, timeout))
}

