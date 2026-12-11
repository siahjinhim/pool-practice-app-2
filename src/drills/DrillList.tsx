import { useRef, useState } from "react"
import { TableView } from "../table/TableView"
import { DrawingPicture } from "./DrawingLayer"
import { DIFFICULTIES, filterDrills, type Attempt, type DrillFilter } from "./model"
import type { ListedDrill } from "./store"

type Props = {
  drills: ListedDrill[]
  attempts: Attempt[]
  filter: DrillFilter
  onFilter: (filter: DrillFilter) => void
  /** Drills are being added. */
  adding: boolean
  onImport: (file: File) => Promise<void>
  onExport: () => Promise<void>
  onAddStarters: () => Promise<void>
  shared: boolean
}

type Whose = "all" | "mine" | "favourites" | "club"

export function DrillList({ drills, attempts, filter, onFilter, adding, onImport, onExport, onAddStarters, shared }: Props) {
  const file = useRef<HTMLInputElement>(null)
  const [whose, setWhose] = useState<Whose>("all")
  const tags = [...new Set(drills.flatMap((d) => d.tags))].sort()
  const visible = filterDrills(drills, filter)
    .filter((d) => whose === "all" || (whose === "mine" ? d.mine : whose === "favourites" ? d.favourite : !d.mine))
    .sort((a, b) => a.name.localeCompare(b.name))

  return (
    <section className="page">
      <header className="page-head">
        <h1>Drills</h1>
        <div className="row">
          <a className="button primary" href="#/drills/new">
            New drill
          </a>
          <button type="button" disabled={adding} onClick={() => file.current?.click()}>
            {adding ? "Adding…" : "Import"}
          </button>
          <button type="button" disabled={!drills.some((d) => d.mine)} onClick={() => void onExport()}>
            Export my drills
          </button>
          <button type="button" disabled={adding} onClick={() => void onAddStarters()}>
            Add starter drills
          </button>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            aria-label="Drill file to import"
            onChange={(e) => {
              const chosen = e.target.files?.[0]
              e.target.value = ""
              if (chosen) void onImport(chosen)
            }}
          />
        </div>
      </header>

      <div className="filters" role="search">
        <label className="grow">
          Search
          <input
            type="search"
            value={filter.text}
            placeholder="Name, instructions or tag"
            onChange={(e) => onFilter({ ...filter, text: e.target.value })}
          />
        </label>
        <label>
          Difficulty
          <select
            value={filter.difficulty ?? ""}
            onChange={(e) => onFilter({ ...filter, difficulty: DIFFICULTIES.find((d) => d === e.target.value) ?? null })}
          >
            <option value="">Any</option>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {d[0]?.toUpperCase() + d.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tag
          <select value={filter.tag ?? ""} onChange={(e) => onFilter({ ...filter, tag: e.target.value || null })}>
            <option value="">Any</option>
            {tags.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        {shared && (
          <label>
            Show
            <select value={whose} onChange={(e) => setWhose(e.target.value as Whose)}>
              <option value="all">All drills</option>
              <option value="mine">My drills</option>
              <option value="favourites">Favourites</option>
              <option value="club">From other members</option>
            </select>
          </label>
        )}
      </div>

      {visible.length === 0 ? (
        <p className="empty">
          {drills.length === 0
            ? "No drills yet. Draw your own with New drill, or press Add starter drills."
            : "No drill matches. Try fewer words or another filter."}
        </p>
      ) : (
        <ul className="cards">
          {visible.map((d) => (
            <DrillCard key={d.id} drill={d} attempts={attempts.filter((a) => a.drillId === d.id)} shared={shared} />
          ))}
        </ul>
      )}
    </section>
  )
}

function DrillCard({ drill, attempts, shared }: { drill: ListedDrill; attempts: Attempt[]; shared: boolean }) {
  const last = [...attempts].sort((a, b) => b.at.localeCompare(a.at))[0]
  const owner = !drill.mine ? `By ${drill.ownerName ?? "a member"}` : drill.visibility === "public" ? "Shared with the club" : "Private"
  return (
    <li>
      <a className="card" href={`#/drills/${drill.id}`}>
        <TableView label={`Picture of ${drill.name}`}>
          <DrawingPicture drawing={drill.drawing} />
        </TableView>
        <h2>
          {drill.favourite && <span aria-label="Favourite">★ </span>}
          {drill.name}
        </h2>
        <p className="meta">
          <span className={`level ${drill.difficulty}`}>{drill.difficulty}</span> Goal {drill.goal.successes}/{drill.goal.tries}
          {last ? `, last time ${last.successes}/${last.tries}` : ""}
        </p>
        {shared && <p className="meta">{owner}</p>}
        {drill.tags.length > 0 && <p className="meta">{drill.tags.join(", ")}</p>}
      </a>
    </li>
  )
}
