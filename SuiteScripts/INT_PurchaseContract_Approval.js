/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 * @NModuleScope SameAccount
 *
 * INT_PurchaseContract_Approval.js
 */

define(['N/log'], (log) => {

    const STATUS = {
        PENDING : '1',
        APPROVED: '2',
        REJECTED: '3'
    };

    const APPROVED_FLAG = 'custbody_int_poc_approved';

    const beforeSubmit = (context) => {

        const { type, UserEventType, newRecord, oldRecord } = context;

        // =========================
        // CREATE
        // =========================
        if (type === UserEventType.CREATE) {

            log.audit({
                title: 'PC_Approval | CREATE',
                details: 'Forzando Pending Approval'
            });

            newRecord.setValue({
                fieldId: 'approvalstatus',
                value: STATUS.PENDING
            });

            newRecord.setValue({
                fieldId: APPROVED_FLAG,
                value: false
            });

            return;
        }

        // =========================
        // EDIT
        // =========================
        if (type === UserEventType.EDIT) {

            const oldStatus = String(
                oldRecord.getValue({
                    fieldId: 'approvalstatus'
                })
            );

            const newStatus = String(
                newRecord.getValue({
                    fieldId: 'approvalstatus'
                })
            );

            log.debug({
                title: 'PC_Approval | EDIT',
                details: `oldStatus=${oldStatus} | newStatus=${newStatus}`
            });

            /**
             * Si el workflow está cambiando explícitamente
             * el estatus a REJECTED o APPROVED,
             * respetar el cambio y no regresar a Pending.
             */
            if (
                oldStatus !== newStatus &&
                (
                    newStatus === STATUS.REJECTED ||
                    newStatus === STATUS.APPROVED
                )
            ) {

                log.audit({
                    title: 'PC_Approval | STATUS CHANGED BY WORKFLOW',
                    details: `Se respeta cambio a status ${newStatus}`
                });

                return;
            }

            /**
             * Si el contrato ya estaba Approved o Rejected
             * y alguien edita el registro,
             * regresar a Pending Approval.
             */
            if (
                oldStatus === STATUS.APPROVED ||
                oldStatus === STATUS.REJECTED
            ) {

                log.audit({
                    title: 'PC_Approval | RESET TO PENDING',
                    details: 'Contrato editado → Pending Approval'
                });

                newRecord.setValue({
                    fieldId: 'approvalstatus',
                    value: STATUS.PENDING
                });

                newRecord.setValue({
                    fieldId: APPROVED_FLAG,
                    value: false
                });
            }
        }
    };

    return { beforeSubmit };

});