'use client';
import { useState } from 'react';

export default function BuscarMascotas() {
    const [busqueda, setBusqueda] = useState('');
    const [mascotas, setMascotas] = useState<any[]>([]);
    const [error, setError] = useState('');
    const [cargando, setCargando] = useState(false);
    const [busquedaRealizada, setBusquedaRealizada] = useState(false);

    const buscarMascotas = async () => {
        if (!busqueda.trim()) return;
        setError('');
        setCargando(true);
        setBusquedaRealizada(false);
        try {
            const rol = localStorage.getItem('x_rol') || 'recepcion';
            const vetId = localStorage.getItem('x_vet_id') || '1';

            const res = await fetch(
                `http://127.0.0.1:8000/mascotas/buscar?q=${encodeURIComponent(busqueda)}`,
                { headers: { 'X-Rol': rol, 'X-Vet-Id': vetId } }
            );

            if (res.status === 403) {
                const data = await res.json();
                setError(`Permiso denegado: ${data.detail}`);
                setMascotas([]);
                return;
            }
            if (!res.ok) throw new Error(`Error del servidor: ${res.status}`);

            const data = await res.json();
            setMascotas(data.mascotas || []);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setCargando(false);
            setBusquedaRealizada(true);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') buscarMascotas();
    };

    const sinResultados = busquedaRealizada && !error && mascotas.length === 0;
    const conResultados = busquedaRealizada && !error && mascotas.length > 0;

    return (
        <div className="space-y-6">
            <h1 className="text-2xl font-bold border-b pb-2">Pantalla 2: Búsqueda (SQL Injection Hardening)</h1>

            <div className="flex gap-2">
                <input
                    type="text"
                    placeholder="Ej: Firulais o ' OR 1=1"
                    className="flex-1 p-2 border rounded"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    onKeyDown={handleKeyDown}
                />
                <button
                    onClick={buscarMascotas}
                    disabled={cargando || !busqueda.trim()}
                    className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {cargando ? 'Buscando...' : 'Buscar'}
                </button>
            </div>

            {error && (
                <div className="p-3 bg-red-100 text-red-700 rounded border border-red-300">
                    {error}
                </div>
            )}

            {sinResultados && (
                <div className="flex items-start gap-3 p-4 rounded-lg border-2 border-yellow-400 bg-yellow-50 text-yellow-800">
                    <span className="text-2xl select-none"></span>
                    <div>
                        <p className="font-bold text-base">Sin resultados bajo la jurisdicción actual</p>
                        <p className="text-sm mt-1">
                            No se encontraron mascotas con el nombre <strong>"{busqueda}"</strong> accesibles
                            para este usuario. Esto puede deberse a los filtros de{' '}
                            <strong>Row-Level Security (RLS)</strong> activos para el rol seleccionado.
                        </p>
                        <p className="text-xs mt-2 opacity-70">
                            Prueba con un rol de mayor acceso (ej. Administrador) en la pantalla de Login.
                        </p>
                    </div>
                </div>
            )}

            {conResultados && (
                <div className="bg-gray-50 p-4 rounded border">
                    <h3 className="font-semibold mb-2">
                        Resultados ({mascotas.length} mascota{mascotas.length !== 1 ? 's' : ''}):
                    </h3>
                    <ul className="list-disc pl-5 space-y-1">
                        {mascotas.map((m: any) => (
                            <li key={m.id}>
                                <span className="font-medium">{m.nombre}</span>{' '}
                                <span className="text-gray-500 text-sm">({m.especie})</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {!busquedaRealizada && !cargando && (
                <p className="text-gray-400 italic text-sm">
                    Escribe un nombre y presiona Buscar o Enter.
                </p>
            )}
        </div>
    );
}