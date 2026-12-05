/**
 * General conditions printed on the rental contract. Shared by the printable
 * invoice and the public online-signing page so the client always signs the
 * same terms the agency prints.
 */
export const CONDITIONS: Array<{ num: string; body: string }> = [
    {
        num: 'Article 1 : UTILISATION DE LA VOITURE :',
        body: "Le locataire s'engage à ne pas laisser conduire la voiture par d'autres personnes que lui-même ou celles agrées par le loueur et dont il se porte garant, et à n'utiliser le véhicule que pour ses besoins personnels. Il est interdit de participer à toute compétition quelle que soit, et d'utiliser le véhicule à des fins illicites ou des transports des marchandises. Le locataire s'engage à ne pas solliciter directement des documents douaniers. Il est interdit au locataire de surcharger le véhicule loué en transportant un nombre de passagers supérieur à celui porté sur le contrat, sous peine d'être déchu de l'assurance.",
    },
    {
        num: "Article 2 : PAS D'ANNULATION :",
        body: "Pas de remboursement en cas de problèmes personnels ni pour l'essence ; tout ce qui est pneumatique est à la charge du client ; les voitures doivent être garées dans les Parking payants avec gardiens. Vol de pneu de secours à la charge du CLIENT. Le procès d'excès de Vitesse est à la charge du client.",
    },
    {
        num: 'Article 3 : ESSENCE ET HUILE :',
        body: "L'essence est à la charge du client. Le locataire doit vérifier en permanence les niveaux d'huile et d'eau, et vérifier les niveaux de la boite de vitesse et du pont arrière tous les 1000 km. Il justifiera de ces travaux par des factures correspondantes (qui lui seront remboursées) sous peine d'avoir à payer une indemnité anormale.",
    },
    {
        num: 'Article 4 : ENTRETIEN ET REPARATION :',
        body: "L'usure mécanique normale est à la charge du loueur. Toutes les réparations provenant, soit d'une usure normale, soit d'une négligence de la part du locataire ou d'une cause accidentelle, seront à sa charge et exécutées par nos soins. Dans le cas où le véhicule serait immobilisé en dehors de la région, les réparations qu'elles soient dues à l'usure normale ou à une cause accidentelle, ne seront exécutées qu'après accord télégraphique du loueur ou par l'agent régional de la marque du véhicule. Elles devront faire l'objet d'une facture acquittée. En aucun cas et en aucune circonstance, le locataire ne pourra réclamer des dommages et intérêts, soit par retard de la remise de la voiture, ou annulation de la location, soit pour immobilisation dans le cas de réparations nécessaires par l'usure normale et effectuées au cours de la location. La responsabilité du loueur ne pourra jamais être invoquée, même en cas d'accidents de personnes ou de choses ayant résulté de vices ou de défauts de construction ou de réparation antérieures.",
    },
    {
        num: 'Article 5 : ASSURANCE :',
        body: "Le locataire est garanti pour les risques suivants : 1. Pour une somme illimitée pour les accidents qu'il peut causer aux tiers, y compris ceux transportés à titre gracieux. 2. Contre le vol et l'incendie de véhicule loué, à l'exclusion des vêtements et de tous les objets transportés. 3. Les frais de rapatriement et d'immobilisation restent toujours à la charge du locataire, quelque soit la formule d'assurance contractée. 4. Le locataire s'engage à déclarer au loueur, dans les 48 heures et immédiatement aux autorités de police, tout accident, vol ou incendie, même partiel sous peine d'être déchu du bénéfice de l'assurance.",
    },
    {
        num: 'Article 6 : LOCATION, CAUTION, PROLONGATION :',
        body: "Le prix de location, ainsi que la caution, sont déterminés par les tarifs en vigueur et payables d'avance. La caution ne pourra servir en aucun cas au loueur. Afin d'éviter toute contestation et pour le cas où le locataire voudrait conserver la voiture pour un temps supérieur à celui indiqué sur le contrat, il devra après avoir obtenu l'accord de s'exposer à des poursuites pour détournement de voiture ou abus de confiance. La journée de location compte de 0 heures à 24 heures et toute journée commencée est due en entier.",
    },
    {
        num: 'Article 7 : RAPATRIEMENT DE LA VOITURE :',
        body: "Le locataire est interdit formellement d'abandonner le véhicule. En cas d'impossibilité matérielle, celui-ci sera rapatrié aux frais et par les soins du locataire, la location restant due jusqu'au retour du véhicule.",
    },
    {
        num: 'Article 8 : PAPIERS DE LA VOITURE :',
        body: "Le locataire remettra dès la fin de la location et à la rentrée de la voiture, la carte grise et tous les papiers nécessaires à sa circulation, faute de quoi, ces pièces étant indispensables à de nouvelles locations, la location continuera à être facturée au prix initial jusqu'à remise à la société. En cas de perte de ces papiers, le locataire devra acquitter le montant des frais de duplicata.",
    },
    {
        num: 'Article 9 : RESPONSABILITE :',
        body: 'Le locataire demeure seul responsable des vols des pièces automobiles, amendes, contraventions et procès verbaux établis contre lui.',
    },
    {
        num: 'Article 10 : COMPETENCE :',
        body: "De convention expresse et en cas de contestation quelconque, le tribunal de Marrakech sera seul compétent, les frais de timbres et d'enregistrement restant à la charge du locataire.",
    },
    {
        num: "Article 11 : EN CAS D'ACCIDENT :",
        body: "Le client est tenu de faire un constat et de signer le PV, sinon les frais d'assurances sont à sa charge.",
    },
    {
        num: 'Article 12 : CONDITIONS POUR LES 4X4 :',
        body: "CHAQUE MATIN : chauffer le moteur 10 mn — vérifier l'eau, les huiles et les pneus — sur la route n'utilisez pas le crabotage — si vous êtes bloqué dans le sable : faire point mort et utiliser le crabotage en 4 roues motrices. Les 4x4 ne doivent pas passer dans les rivières ou sur les sables côtières. En cas d'accident sans justification (constat de police ou de gendarmerie avec n° de P.V) les dommages sont à la charge du client. La voiture est toujours à la charge de la personne sur le contrat de location. La voiture ne doit être laissée près de la plage ou la rivière ou dans les zones interdites.",
    },
]
