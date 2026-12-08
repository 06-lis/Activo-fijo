import React from 'react';
import ReactDOM from 'react-dom/client';
import { ApolloClient, InMemoryCache, ApolloProvider, createHttpLink } from '@apollo/client';
import { setContext } from '@apollo/client/link/context';

import App from './App';
import './index.css';
import { ensureCsrfCookie } from './utils/csrf';

const httpLink = createHttpLink({
  uri: '/graphql/',
  credentials: 'include',
});

const csrfLink = setContext(async (_, { headers }) => {
  const csrfToken = await ensureCsrfCookie();
  return {
    headers: {
      ...headers,
      ...(csrfToken ? { 'X-CSRFToken': csrfToken } : {}),
    },
  };
});

const client = new ApolloClient({
  link: csrfLink.concat(httpLink),
  cache: new InMemoryCache(),
  defaultOptions: {
    watchQuery: {
      fetchPolicy: 'cache-and-network',
    },
    query: {
      fetchPolicy: 'network-only',
    },
  },
});

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);

root.render(
  <ApolloProvider client={client}>
    <App />
  </ApolloProvider>
);
