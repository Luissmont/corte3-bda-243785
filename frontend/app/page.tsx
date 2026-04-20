'use client';
import { useState } from 'react';

export default function ClinicaVet() {
  const [rol, setRol] = useState('admin');
  const [vetId, setVetId] = useState('1');

  const [busqueda, setBusqueda] = useState('');
  const [mascotas, setMascotas] = useState([]);
  const [vacunas, setVacunas] = useState({ datos: [], fuente: '', latencia: 0 });

  const API_URL = 'http://127.0.0.1:8000';

  const llamarAPI = async (endpoint: string, method = 'GET') => {
    const inicio = performance.now();
    const res = await fetch(`${API_URL}${endpoint}`, {
      method,
      headers: {
        'X-Rol': rol,
        'X-Vet-Id': vetId,
      }
    });
    const fin = performance.now();
    const data = await res.json();
    return { ...data, latencia: (fin - inicio).toFixed(2) };
  };

  const buscarMascotas = async () => {
    const data = await llamarAPI(`/mascotas/buscar?q=${busqueda}`);
    setMascotas(data.mascotas || []);
  };

  const verVacunacion = async () => {
    const data = await llamarAPI('/vacunacion-pendiente');
    setVacunas({ datos: data.datos || [], fuente: data.fuente, latencia: data.latencia });
  };

  return (
    <main className="p-8 max-w-4xl mx-auto space-y-8 font-sans">
      <h1 className="text-2xl font-bold border-b pb-2">Panel de Control - Clínica Veterinaria</h1>

      <section className="bg-gray-100 p-4 rounded shadow-sm">
        <h2 className="font-semibold mb-3 text-gray-700">Login con selección de rol (Prueba de GRANT/RLS)</h2>
        <div className="flex gap-4 items-center">
          <select
            value={rol}
            onChange={(e) => setRol(e.target.value)}
            className="p-2 border rounded bg-white"
          >
            <option value="admin">Administrador</option>
            <option value="recepcion">Recepción</option>
            <option value="veterinario">Veterinario</option>
          </select>

          {rol === 'veterinario' && (
            <select
              value={vetId}
              onChange={(e) => setVetId(e.target.value)}
              className="p-2 border rounded bg-white"
            >
              <option value="1">Dr. López (ID: 1)</option>
              <option value="2">Dra. García (ID: 2)</option>
              <option value="3">Dr. Méndez (ID: 3)</option>
            </select>
          )}
          <span className="text-sm text-blue-600 font-medium">Headers activos: X-Rol: {rol} {rol === 'veterinario' && `| X-Vet-Id: ${vetId}`}</span>
        </div>
      </section>

      <section className="border p-4 rounded">
        <h2 className="font-semibold mb-3">Búsqueda de Mascotas (Input de Texto Libre)</h2>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Introduce nombre de mascota..."
            className="flex-1 p-2 border rounded"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
          <button onClick={buscarMascotas} className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600">Buscar</button>
        </div>
        <div className="mt-4 text-sm bg-gray-50 p-2 rounded">
          <strong>Resultados:</strong> {mascotas.length > 0 ? mascotas.map((m: any) => m.nombre).join(', ') : 'Sin resultados'}
        </div>
      </section>

      <section className="border p-4 rounded">
        <h2 className="font-semibold mb-3">Listado de Vacunación Pendiente</h2>
        <button onClick={verVacunacion} className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 mb-4">
          Consultar Lista
        </button>

        {vacunas.fuente && (
          <div className="mb-4 text-sm grid grid-cols-2 gap-4">
            <div className={`p-2 rounded font-bold ${vacunas.fuente === 'redis' ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>
              Fuente: {vacunas.fuente.toUpperCase()}
            </div>
            <div className="p-2 bg-gray-100 rounded">
              Latencia: <span className="font-mono">{vacunas.latencia}ms</span>
            </div>
          </div>
        )}

        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-gray-200">
              <th className="p-2 border">Mascota</th>
              <th className="p-2 border">Dueño</th>
              <th className="p-2 border">Vacuna Pendiente</th>
            </tr>
          </thead>
          <tbody>
            {vacunas.datos.map((v: any, idx: number) => (
              <tr key={idx} className="border-b">
                <td className="p-2">{v.nombre_mascota}</td>
                <td className="p-2">{v.nombre_dueno}</td>
                <td className="p-2">{v.nombre_vacuna}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}