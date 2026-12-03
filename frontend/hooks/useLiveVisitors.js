'use client';

import { useEffect, useState } from 'react';
import { connectLiveSocket } from '@/services/socket';

const initial = { count: 0, feed: [], connected: false, connectionError: false };

export function useLiveVisitors(projectId) {
  const [live, setLive] = useState(null);
  useEffect(() => {
    const socket = connectLiveSocket(projectId);
    let active = true;
    function update(change) {
      if (!active) return;
      setLive(current => ({
        ...(current?.projectId === projectId ? current : initial),
        ...change(current?.projectId === projectId ? current : initial),
        projectId
      }));
    }
    socket.on('connect', () => update(() => ({ connected: true, connectionError: false })));
    socket.on('disconnect', () => update(() => ({ connected: false, count: 0 })));
    socket.on('connect_error', () => update(() => ({ connected: false, connectionError: !socket.active })));
    socket.on('live:count', payload => {
      if (payload.projectId === projectId) update(() => ({ count: payload.count }));
    });
    socket.on('event:new', payload => {
      if (payload.projectId === projectId) update(state => ({ feed: [payload, ...state.feed].slice(0, 50) }));
    });
    return () => {
      active = false;
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [projectId]);

  return live?.projectId === projectId ? live : initial;
}
