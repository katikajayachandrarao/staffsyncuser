import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import Profile from './pages/Profile';
import NotFound from './pages/NotFound';
import Workspace from './pages/Workspace';
const sections=['dashboard','employees','attendance','leaves','payroll','departments','shifts','performance','announcements','reports'];
function App(){return <Router><AuthProvider><Routes><Route path="/login" element={<Login/>}/><Route path="/register" element={<Register/>}/>{sections.map(section=><Route key={section} path={section==='dashboard'?'/dashboard':`/${section}`} element={<ProtectedRoute><Workspace section={section}/></ProtectedRoute>}/>)}<Route path="/profile" element={<ProtectedRoute><Profile/></ProtectedRoute>}/><Route path="/" element={<Navigate to="/dashboard" replace/>}/><Route path="*" element={<NotFound/>}/></Routes></AuthProvider></Router>}
export default App;
