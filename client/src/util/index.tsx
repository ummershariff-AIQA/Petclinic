import { IHttpMethod } from '../types';
import { getAuthHeader } from './auth';

declare var __API_SERVER_URL__;
const BACKEND_URL = (typeof __API_SERVER_URL__ === 'undefined' ? 'http://localhost:9966/petclinic' : __API_SERVER_URL__);

export const url = (path: string): string => `${BACKEND_URL}/${path}`;

/**
 * Build headers object with optional Authorization header
 */
const buildHeaders = (includeContentType: boolean = true): HeadersInit => {
  const headers: any = {
    'Accept': 'application/json'
  };

  if (includeContentType) {
    headers['Content-Type'] = 'application/json';
  }

  const authHeader = getAuthHeader();
  if (authHeader) {
    headers['Authorization'] = authHeader;
  }

  return headers;
};

/**
 * Fetch with authentication - use this for GET requests
 * Automatically includes Authorization header if user is logged in
 */
export const fetchWithAuth = (requestUrl: string): Promise<Response> => {
  console.log('Fetching ' + requestUrl);
  return fetch(requestUrl, {
    method: 'GET',
    headers: buildHeaders(false)
  });
};

/**
 * path: relative PATH without host and port (i.e. '/api/123')
 * data: object that will be passed as request body
 * onSuccess: callback handler if request succeeded. Succeeded means it could technically be handled (i.e. valid json is returned)
 * regardless of the HTTP status code.
 */
export const submitForm = (method: IHttpMethod, path: string, data: any, onSuccess: (status: number, response: any) => void) => {
  const requestUrl = url(path);

  const fetchParams = {
    method: method,
    headers: buildHeaders(true),
    body: JSON.stringify(data)
  };

  console.log('Submitting to ' + method + ' ' + requestUrl);
  return fetch(requestUrl, fetchParams)
    .then(response => response.status === 204 ? onSuccess(response.status, {}) : response.json().then(result => onSuccess(response.status, result)));
};
