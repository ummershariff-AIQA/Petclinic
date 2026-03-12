/**
 * Authentication utilities for managing user credentials in localStorage
 * 
 * Note: Storing credentials in localStorage is not secure for production.
 * This is a simplified implementation for development purposes.
 */

const AUTH_USERNAME_KEY = 'auth_username';
const AUTH_PASSWORD_KEY = 'auth_password';

/**
 * Store user credentials in localStorage
 */
export const setCredentials = (username: string, password: string): void => {
  localStorage.setItem(AUTH_USERNAME_KEY, username);
  localStorage.setItem(AUTH_PASSWORD_KEY, password);
};

/**
 * Get stored credentials from localStorage
 * Returns null if no credentials are stored
 */
export const getCredentials = (): { username: string; password: string } | null => {
  const username = localStorage.getItem(AUTH_USERNAME_KEY);
  const password = localStorage.getItem(AUTH_PASSWORD_KEY);
  if (username && password) {
    return { username, password };
  }
  return null;
};

/**
 * Clear stored credentials from localStorage (logout)
 */
export const clearCredentials = (): void => {
  localStorage.removeItem(AUTH_USERNAME_KEY);
  localStorage.removeItem(AUTH_PASSWORD_KEY);
};

/**
 * Check if user is currently authenticated
 */
export const isAuthenticated = (): boolean => {
  return getCredentials() !== null;
};

/**
 * Get the username of the currently authenticated user
 * Returns null if not authenticated
 */
export const getUsername = (): string | null => {
  const creds = getCredentials();
  return creds ? creds.username : null;
};

/**
 * Get Authorization header value for API requests
 * Returns Base64 encoded Basic Auth header or null if not authenticated
 */
export const getAuthHeader = (): string | null => {
  const creds = getCredentials();
  if (creds) {
    return 'Basic ' + btoa(`${creds.username}:${creds.password}`);
  }
  return null;
};


