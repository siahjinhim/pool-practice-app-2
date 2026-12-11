import type { Attempt, Drill, DrillImage } from "./model"

export type Visibility = "private" | "public"

/** A drill as the list shows it. On your own device every drill is yours. */
export type ListedDrill = Drill & {
  mine: boolean
  visibility: Visibility
  /** Set for other members' public drills. */
  ownerName: string | null
  favourite: boolean
}

/** What a place that keeps drills must be able to do. There is one for this device and one for the club. */
export interface DrillStore {
  listDrills(): Promise<ListedDrill[]>
  saveDrill(drill: Drill): Promise<void>
  deleteDrill(id: string): Promise<void>
  /** Your own attempts only. */
  listAttempts(): Promise<Attempt[]>
  addAttempt(attempt: Attempt): Promise<void>
  deleteAttempt(id: string): Promise<void>
  listImages(drillId: string): Promise<DrillImage[]>
  readImage(image: DrillImage): Promise<Blob>
  addImage(image: DrillImage, picture: Blob): Promise<void>
  deleteImage(image: DrillImage): Promise<void>
  /** Null when there is nobody to share with. */
  sharing: Sharing | null
}

export interface Sharing {
  setVisibility(drillId: string, visibility: Visibility): Promise<void>
  setFavourite(drillId: string, favourite: boolean): Promise<void>
  /** Admins may delete anyone's drill. */
  isAdmin: boolean
}
