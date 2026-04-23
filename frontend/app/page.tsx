'use client';
import { useState, useEffect } from 'react';

export default function Login() {
  const [rol, setRol] = useState('admin');
  const [vetId, setVetId] = useState('1');
  const [guardado, setGuardado] = useState(false);

  useEffect(() => {
    const rolGuardado = localStorage.getItem('x_rol');
    const vetIdGuardado = localStorage.getItem('x_vet_id');
    if (rolGuardado) setRol(rolGuardado);
    if (vetIdGuardado) setVetId(vetIdGuardado);
  }, []);

  const guardarSesion = () => {
    localStorage.setItem('x_rol', rol);
    localStorage.setItem('x_vet_id', vetId);
    setGuardado(true);
    setTimeout(() => setGuardado(false), 2000);
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold border-b pb-2">Pantalla 1: Login y Selección de Rol</h1>
      <div className="bg-gray-100 p-6 rounded-lg shadow-sm border space-y-4">
        <div>
          <label className="block font-semibold mb-1">Selecciona tu Rol:</label>
          <select value={rol} onChange={(e) => setRol(e.target.value)} className="w-full p-2 border rounded">
            <option value="admin">Administrador (Acceso total)</option>
            <option value="recepcion">Recepción (Sin acceso a vacunas)</option>
            <option value="veterinario">Veterinario (Filtro RLS activo)</option>
          </select>
        </div>

        {rol === 'veterinario' && (
          <div>
            <label className="block font-semibold mb-1">Identidad del Veterinario (RLS):</label>
            <select value={vetId} onChange={(e) => setVetId(e.target.value)} className="w-full p-2 border rounded">
              <option value="1">Dr. López (ID: 1)</option>
              <option value="2">Dra. García (ID: 2)</option>
              <option value="3">Dr. Méndez (ID: 3)</option>
            </select>
          </div>
        )}

        <button onClick={guardarSesion} className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700 font-medium">
          Iniciar Sesión
        </button>
        {guardado && <p className="text-green-600 font-semibold text-sm">¡Sesión guardada en el navegador!</p>}
      </div>
    </div>
  );
}