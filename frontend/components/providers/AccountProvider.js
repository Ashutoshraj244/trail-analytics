'use client';

import { createContext, useContext, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { endpoints } from '@/services/api';

const AccountContext = createContext(null);
const accountKey = ['account'];

export function AccountProvider({ children }) {
  const client = useQueryClient();
  const current = useQuery({ queryKey: accountKey, queryFn: endpoints.account, retry: false, staleTime: 0 });

  useEffect(() => {
    const expired = () => { void client.invalidateQueries({ queryKey: accountKey }); };
    window.addEventListener('trail:session-expired', expired);
    return () => window.removeEventListener('trail:session-expired', expired);
  }, [client]);

  async function login(input) {
    await client.cancelQueries({ queryKey: accountKey });
    const account = await endpoints.login(input);
    client.setQueryData(accountKey, account);
  }

  async function logout() {
    await endpoints.logout();
    await client.cancelQueries();
    client.setQueryData(accountKey, null);
    client.removeQueries({ predicate: query => query.queryKey[0] !== 'account' });
  }

  return <AccountContext.Provider value={{
    account: current.data, pending: current.isPending, error: current.isError, retry: current.refetch, login, logout
  }}>{children}</AccountContext.Provider>;
}

export function useAccount() {
  return useContext(AccountContext);
}
