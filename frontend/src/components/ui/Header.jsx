import { Moon, Sun, ArrowLeft, BarChart3 } from 'lucide-react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { fetchSrsDue } from '../../core/services/srsService'

export const Header = ({ theme, toggleTheme }) => {
  const navigate = useNavigate()
  const location = useLocation()

  const canGoBack = location.pathname !== '/'
  const isStatsPage = location.pathname === '/stats'

  const { data: dueData } = useQuery({
    queryKey: ['srs-due'],
    queryFn: () => fetchSrsDue(1),
    staleTime: 60 * 1000,
    retry: 1,
  })

  const dueCount = dueData?.due_count ?? 0

  return (
    <header className="absolute top-0 w-full p-6 flex justify-between items-center z-10">
      <div>
        {canGoBack && (
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2 text-slate-500 hover:text-primary transition-colors py-1 px-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowLeft size={20} />
            <span className="font-bold text-sm">Inicio</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        {!isStatsPage && (
          <button
            onClick={() => navigate('/stats')}
            className="flex items-center gap-2 px-3 py-2 bg-white/80 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-700 dark:text-slate-200 hover:text-violet-600 dark:hover:text-violet-400 transition-colors border border-slate-200 dark:border-slate-700 text-xs font-bold"
            title="Abrir panel de estadísticas y repasos SRS"
          >
            <BarChart3 size={16} />
            <span className="hidden sm:inline">Estadísticas</span>
            {dueCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-black leading-none">
                {dueCount}
              </span>
            )}
          </button>
        )}

        <button
          onClick={toggleTheme}
          aria-label="Alternar entre tema claro y oscuro"
          className="p-2 bg-slate-200 dark:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 hover:text-primary dark:hover:text-primary transition-colors border border-slate-300 dark:border-slate-700"
          title="Alternar entre blanco y negro"
        >
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      </div>
    </header>
  )
}
