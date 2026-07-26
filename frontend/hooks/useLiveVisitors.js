'use client';

import { useEffect, useState } from 'react';
import { getSocket } from '@/services/socket';
export function useLiveVisitors(projectId) {
  const [count, setCount] = useState(0);
  const [feed, setFeed] = useState([]);
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const socket = getSocket();
    const onConnect = () => {
      setConnected(true);
      socket.emit('subscribe', projectId);
    };
    const onDisconnect = () => setConnected(false);
    const onCount = payload => {
      if (payload.projectId === projectId) setCount(payload.count);
    };
    const onEvent = payload => {
      if (payload.projectId === projectId) {
        setFeed(prev => [payload, ...prev].slice(0, 50));
      }
    };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('live:count', onCount);
    socket.on('event:new', onEvent);
    if (socket.connected) onConnect();
    return () => {
      socket.emit('unsubscribe', projectId);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('live:count', onCount);
      socket.off('event:new', onEvent);
    };
  }, [projectId]);
  return {
    count,
    feed,
    connected
  };
}