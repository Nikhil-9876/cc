// Client/src/services/auth.js — Cognito auth wrapper using amazon-cognito-identity-js
import {
    CognitoUserPool,
    CognitoUser,
    AuthenticationDetails,
    CognitoUserAttribute,
} from 'amazon-cognito-identity-js';

const poolData = {
    UserPoolId: import.meta.env.VITE_COGNITO_USER_POOL_ID || '',
    ClientId: import.meta.env.VITE_COGNITO_CLIENT_ID || '',
};

const userPool = new CognitoUserPool(poolData);

function getErrorMessage(error) {
    if (!error) return '';
    if (typeof error === 'string') return error;
    return error.message || error.code || error.name || '';
}

export function formatAuthError(error, fallbackMessage) {
    const message = getErrorMessage(error);
    const normalizedMessage = message.toLowerCase();

    if (normalizedMessage.includes('secret_hash') || normalizedMessage.includes('secret hash')) {
        return 'Cognito is using an app client with a secret. This web app needs a no-secret app client, and VITE_COGNITO_CLIENT_ID should point to that client.';
    }

    return message || fallbackMessage;
}

/**
 * Sign up a new user.
 */
export function signUp(email, password, attributes = {}) {
    return new Promise((resolve, reject) => {
        const attributeList = [];

        if (attributes.name) {
            attributeList.push(
                new CognitoUserAttribute({ Name: 'name', Value: attributes.name })
            );
        }
        attributeList.push(
            new CognitoUserAttribute({ Name: 'email', Value: email })
        );

        userPool.signUp(email, password, attributeList, null, (err, result) => {
            if (err) return reject(err);
            resolve(result);
        });
    });
}

/**
 * Confirm sign-up with verification code.
 */
export function confirmSignUp(email, code) {
    return new Promise((resolve, reject) => {
        const cognitoUser = new CognitoUser({
            Username: email,
            Pool: userPool,
        });

        cognitoUser.confirmRegistration(code, true, (err, result) => {
            if (err) return reject(err);
            resolve(result);
        });
    });
}

/**
 * Sign in and return the session.
 */
export function signIn(email, password) {
    return new Promise((resolve, reject) => {
        const cognitoUser = new CognitoUser({
            Username: email,
            Pool: userPool,
        });

        const authDetails = new AuthenticationDetails({
            Username: email,
            Password: password,
        });

        cognitoUser.authenticateUser(authDetails, {
            onSuccess: (session) => resolve(session),
            onFailure: (err) => reject(err),
        });
    });
}

/**
 * Sign out the current user.
 */
export function signOut() {
    const user = userPool.getCurrentUser();
    if (user) {
        user.signOut();
    }
}

/**
 * Refresh the current session silently.
 */
export function refreshSession() {
    return new Promise((resolve, reject) => {
        const user = userPool.getCurrentUser();
        if (!user) return reject(new Error('No current user'));

        user.getSession((err, session) => {
            if (err) return reject(err);
            if (session.isValid()) return resolve(session);

            user.refreshSession(session.getRefreshToken(), (refreshErr, newSession) => {
                if (refreshErr) return reject(refreshErr);
                resolve(newSession);
            });
        });
    });
}

/**
 * Get the current authenticated CognitoUser, or null.
 */
export function getCurrentUser() {
    return userPool.getCurrentUser();
}

/**
 * Get a valid access token string (refreshing if needed).
 * Returns null if no user is logged in.
 */
export async function getAccessToken() {
    try {
        const session = await refreshSession();
        return session.getAccessToken().getJwtToken();
    } catch {
        return null;
    }
}

/**
 * Get the ID token (contains user attributes like name, email).
 */
export async function getIdToken() {
    try {
        const session = await refreshSession();
        return session.getIdToken().getJwtToken();
    } catch {
        return null;
    }
}

/**
 * Initiate forgot-password flow.
 */
export function forgotPassword(email) {
    return new Promise((resolve, reject) => {
        const cognitoUser = new CognitoUser({
            Username: email,
            Pool: userPool,
        });

        cognitoUser.forgotPassword({
            onSuccess: (result) => resolve(result),
            onFailure: (err) => reject(err),
        });
    });
}

/**
 * Confirm new password (forgot-password flow).
 */
export function confirmForgotPassword(email, code, newPassword) {
    return new Promise((resolve, reject) => {
        const cognitoUser = new CognitoUser({
            Username: email,
            Pool: userPool,
        });

        cognitoUser.confirmPassword(code, newPassword, {
            onSuccess: () => resolve(),
            onFailure: (err) => reject(err),
        });
    });
}

/**
 * Change password (requires current session).
 */
export function changePassword(oldPassword, newPassword) {
    return new Promise((resolve, reject) => {
        const user = userPool.getCurrentUser();
        if (!user) return reject(new Error('No current user'));

        user.getSession((err) => {
            if (err) return reject(err);

            user.changePassword(oldPassword, newPassword, (changeErr, result) => {
                if (changeErr) return reject(changeErr);
                resolve(result);
            });
        });
    });
}
